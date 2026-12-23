package kr.tickernet.api.quote.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import kr.tickernet.api.quote.config.KisProperties;
import kr.tickernet.api.quote.dto.QuoteDtos;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.WebSocket;
import java.time.Duration;
import java.util.Map;
import java.util.concurrent.*;
import java.util.concurrent.atomic.AtomicBoolean;

@Service
public class KisQuoteService {

    private static final Logger log = LoggerFactory.getLogger(KisQuoteService.class);

    private static final long SNAPSHOT_TTL_MS = 60_000L;

    private final KisProperties properties;
    private final KisAuthService authService;
    private final ObjectMapper objectMapper;
    private final HttpClient httpClient;

    private final ConcurrentHashMap<String, QuoteDtos.QuoteMessage> latestByKey = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, Long> snapshotFetchedAt = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, SessionEntry> sessionsByTrId = new ConcurrentHashMap<>();

    public KisQuoteService(KisProperties properties, KisAuthService authService, ObjectMapper objectMapper) {
        this.properties = properties;
        this.authService = authService;
        this.objectMapper = objectMapper;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public QuoteDtos.QuoteStatus subscribe(String symbol, String market) {
        String normalizedSymbol = normalizeSymbol(symbol);
        String normalizedMarket = normalizeMarket(market);
        String trId = resolveTrId(normalizedMarket);
        String trKey = toTrKey(normalizedSymbol, normalizedMarket);
        String lookupKey = key(normalizedMarket, normalizedSymbol);

        SessionEntry session = sessionsByTrId.computeIfAbsent(trId, id -> new SessionEntry(id, new AtomicBoolean(false)));
        synchronized (session) {
            try {
                ensureConnected(session);
                sendSubscribeMessage(session, trId, trKey, true);
                session.subscribedKeys.add(lookupKey);
                session.symbolAlias.put(trKey, normalizedSymbol);
                session.symbolAlias.put(normalizedSymbol, normalizedSymbol);
            } catch (Exception e) {
                log.warn("KIS subscribe failed (fallback to snapshot). symbol={}, market={}, trId={}, trKey={}, reason={}",
                        normalizedSymbol, normalizedMarket, trId, trKey, e.getMessage());
                if (session.webSocket == null || !session.connected.get()) {
                    session.connected.set(false);
                }
            }
        }

        return getStatus(normalizedSymbol, normalizedMarket);
    }

    public QuoteDtos.QuoteStatus getStatus(String symbol, String market) {
        String normalizedSymbol = normalizeSymbol(symbol);
        String normalizedMarket = normalizeMarket(market);
        String trId = resolveTrId(normalizedMarket);
        String lookupKey = key(normalizedMarket, normalizedSymbol);
        SessionEntry session = sessionsByTrId.get(trId);
        boolean connected = session != null && session.connected.get() && session.webSocket != null;
        boolean subscribed = session != null && session.subscribedKeys.contains(lookupKey);

        QuoteDtos.QuoteMessage latest = latestByKey.get(lookupKey);
        boolean isSnapshot = latest != null && isSnapshotTrId(latest.trId());
        long fetchedAt = snapshotFetchedAt.getOrDefault(lookupKey, 0L);
        if (latest == null || (isSnapshot && System.currentTimeMillis() - fetchedAt > SNAPSHOT_TTL_MS)) {
            QuoteDtos.QuoteMessage fresh = "CRYPTO".equals(normalizedMarket)
                    ? fetchCoinGeckoSnapshot(normalizedSymbol, normalizedMarket)
                    : fetchYahooSnapshot(normalizedSymbol, normalizedMarket);
            if (fresh != null) {
                latest = fresh;
                latestByKey.put(lookupKey, fresh);
                snapshotFetchedAt.put(lookupKey, System.currentTimeMillis());
            } else if (latest != null) {
                // 재조회 실패 시 마지막 스냅샷 유지하되 TTL 갱신으로 매 요청마다 재시도하지 않음
                snapshotFetchedAt.put(lookupKey, System.currentTimeMillis());
            }
        }

        return new QuoteDtos.QuoteStatus(normalizedSymbol, normalizedMarket, subscribed, connected, latest);
    }

    public QuoteDtos.QuoteMessage getLatest(String symbol, String market) {
        return latestByKey.get(key(normalizeMarket(market), normalizeSymbol(symbol)));
    }

    private void ensureConnected(SessionEntry session) {
        if (session.webSocket != null && session.connected.get()) {
            return;
        }
        if (!properties.isConfigured()) {
            throw new IllegalStateException("KIS API 설정이 없습니다. KIS_APP_KEY / KIS_APP_SECRET 환경변수를 확인하세요.");
        }

        session.approvalKey = authService.issueApprovalKey();
        String wsUri = buildWsUri(session.trId);
        log.info("KIS WebSocket 연결 시도: trId={}, uri={}", session.trId, wsUri);

        try {
            WebSocket ws = httpClient.newWebSocketBuilder()
                    .connectTimeout(Duration.ofSeconds(10))
                    .buildAsync(URI.create(wsUri), new KisWebSocketListener(session.trId))
                    .get(15, TimeUnit.SECONDS);
            session.webSocket = ws;
            session.connected.set(true);
            log.info("KIS WebSocket 연결 완료: trId={}", session.trId);
        } catch (Exception e) {
            session.connected.set(false);
            session.webSocket = null;
            throw new IllegalStateException("KIS WebSocket 연결에 실패했습니다.", e);
        }
    }

    private void sendSubscribeMessage(SessionEntry session, String trId, String symbol, boolean subscribe) {
        try {
            ObjectNode root = objectMapper.createObjectNode();
            ObjectNode header = root.putObject("header");
            header.put("approval_key", session.approvalKey);
            header.put("custtype", properties.custType());
            header.put("tr_type", subscribe ? "1" : "2");
            header.put("content-type", "utf-8");

            ObjectNode body = root.putObject("body");
            ObjectNode input = body.putObject("input");
            input.put("tr_id", trId);
            input.put("tr_key", symbol);

            String payload = objectMapper.writeValueAsString(root);
            session.webSocket.sendText(payload, true).get(10, TimeUnit.SECONDS);
            log.info("KIS 구독 요청 전송: trId={}, trKey={}, subscribe={}", trId, symbol, subscribe);
        } catch (Exception e) {
            throw new IllegalStateException("KIS 구독 요청 전송에 실패했습니다.", e);
        }
    }

    private String buildWsUri(String trId) {
        String base = properties.wsUrl();
        if (base.endsWith("/")) {
            base = base.substring(0, base.length() - 1);
        }
        // KIS 실전/모의 모두 /tryitout/{TR_ID} 경로 사용
        return base + "/tryitout/" + trId;
    }

    private String resolveTrId(String market) {
        return switch (market) {
            case "US", "NASDAQ", "NYSE", "AMEX" -> "HDFSCNT0"; // 해외주식 실시간체결가
            case "KOSPI", "KOSDAQ", "KRX", "DOMESTIC", "" -> "H0STCNT0"; // 국내주식 실시간체결가
            default -> "H0STCNT0";
        };
    }

    private String normalizeSymbol(String symbol) {
        return symbol == null ? "" : symbol.trim().toUpperCase();
    }

    private String toTrKey(String symbol, String market) {
        String s = normalizeSymbol(symbol);
        String m = normalizeMarket(market);
        if ("US".equals(m) || "NASDAQ".equals(m) || "NYSE".equals(m) || "AMEX".equals(m)) {
            // 이미 KIS 해외 실시간 형식(D+시장3+심볼)인 경우 그대로 사용
            if (s.matches("^D(NAS|NYS|AMS).+")) return s;
            String ex = switch (m) {
                case "NYSE" -> "NYS";
                case "AMEX" -> "AMS";
                default -> "NAS"; // US/NASDAQ 기본
            };
            return "D" + ex + s;
        }
        return s;
    }

    private String normalizeMarket(String market) {
        if (market == null) return "";
        return market.trim().toUpperCase();
    }

    private String key(String market, String symbol) {
        return resolveTrId(market) + "|" + symbol;
    }

    @PreDestroy
    public void shutdown() {
        for (SessionEntry session : sessionsByTrId.values()) {
            synchronized (session) {
                try {
                    if (session.webSocket != null) {
                        session.webSocket.sendClose(WebSocket.NORMAL_CLOSURE, "shutdown");
                    }
                } catch (Exception e) {
                    log.debug("KIS WebSocket 종료 중 오류: trId={}", session.trId, e);
                } finally {
                    session.connected.set(false);
                }
            }
        }
    }

    private class KisWebSocketListener implements WebSocket.Listener {
        private final String trId;
        private final StringBuilder textBuffer = new StringBuilder();

        private KisWebSocketListener(String trId) {
            this.trId = trId;
        }

        @Override
        public void onOpen(WebSocket webSocket) {
            log.info("KIS WebSocket open: trId={}", trId);
            WebSocket.Listener.super.onOpen(webSocket);
        }

        @Override
        public CompletionStage<?> onText(WebSocket webSocket, CharSequence data, boolean last) {
            textBuffer.append(data);
            if (last) {
                String message = textBuffer.toString();
                textBuffer.setLength(0);
                handleMessage(message);
            }
            webSocket.request(1);
            return CompletableFuture.completedFuture(null);
        }

        @Override
        public CompletionStage<?> onPing(WebSocket webSocket, java.nio.ByteBuffer message) {
            webSocket.request(1);
            return CompletableFuture.completedFuture(null);
        }

        @Override
        public CompletionStage<?> onPong(WebSocket webSocket, java.nio.ByteBuffer message) {
            webSocket.request(1);
            return CompletableFuture.completedFuture(null);
        }

        @Override
        public CompletionStage<?> onClose(WebSocket webSocket, int statusCode, String reason) {
            log.warn("KIS WebSocket closed: trId={}, status={}, reason={}", trId, statusCode, reason);
            SessionEntry session = sessionsByTrId.get(trId);
            if (session != null) {
                session.connected.set(false);
            }
            return CompletableFuture.completedFuture(null);
        }

        @Override
        public void onError(WebSocket webSocket, Throwable error) {
            log.error("KIS WebSocket error: trId={}", trId, error);
            SessionEntry session = sessionsByTrId.get(trId);
            if (session != null) {
                session.connected.set(false);
            }
        }
    }

    private static boolean isSnapshotTrId(String trId) {
        return "YAHOO".equals(trId) || "COINGECKO".equals(trId);
    }

    private QuoteDtos.QuoteMessage fetchYahooSnapshot(String symbol, String market) {
        try {
            String m = normalizeMarket(market);
            if ("CRYPTO".equals(m)) {
                return fetchCoinGeckoSnapshot(symbol, m);
            }

            String yahooSymbol = toYahooSymbol(symbol, m);
            if (yahooSymbol == null) return null;

            String url = "https://query1.finance.yahoo.com/v8/finance/chart/" + yahooSymbol + "?interval=1d&range=1d";
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(5))
                    .header("User-Agent", "Mozilla/5.0")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Yahoo Finance 시세 조회 실패: symbol={}, status={}", yahooSymbol, response.statusCode());
                return null;
            }

            JsonNode root = objectMapper.readTree(response.body());
            JsonNode meta = root.path("chart").path("result").path(0).path("meta");
            if (meta.isMissingNode() || meta.isNull()) return null;

            double price = meta.path("regularMarketPrice").asDouble(Double.NaN);
            if (Double.isNaN(price)) return null;

            double prevClose = meta.path("chartPreviousClose").asDouble(Double.NaN);
            if (Double.isNaN(prevClose)) {
                prevClose = meta.path("previousClose").asDouble(Double.NaN);
            }

            String changeRate = null;
            String sign = null;
            if (!Double.isNaN(prevClose) && prevClose != 0d) {
                double rate = ((price - prevClose) / prevClose) * 100.0;
                changeRate = String.format(java.util.Locale.US, "%.2f", rate);
                if (rate > 0) sign = "2";
                else if (rate < 0) sign = "5";
                else sign = "3";
            }

            String time = meta.path("regularMarketTime").asText(null);
            String priceStr;
            if ("US".equals(m)) {
                priceStr = String.format(java.util.Locale.US, "%.2f", price);
            } else {
                priceStr = String.format(java.util.Locale.US, "%.0f", price);
            }

            QuoteDtos.QuoteMessage quote = new QuoteDtos.QuoteMessage(
                    symbol,
                    m,
                    "YAHOO",
                    priceStr,
                    changeRate,
                    sign,
                    null,
                    time,
                    null
            );

            System.out.println("[YAHOO QUOTE] symbol=" + symbol + " yahoo=" + yahooSymbol + " price=" + priceStr + " changeRate=" + changeRate);
            log.info("[YAHOO QUOTE] symbol={} yahoo={} price={} changeRate={}", symbol, yahooSymbol, priceStr, changeRate);
            return quote;
        } catch (Exception e) {
            log.warn("시세 스냅샷 조회 중 오류: symbol={}, market={}", symbol, market, e);
            return null;
        }
    }

    private QuoteDtos.QuoteMessage fetchCoinGeckoSnapshot(String symbol, String market) {
        try {
            String s = normalizeSymbol(symbol).toLowerCase();
            String url = "https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&symbols=" + s
                    + "&order=market_cap_desc&per_page=10&page=1&sparkline=false&price_change_percentage=24h";

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(url))
                    .timeout(Duration.ofSeconds(7))
                    .header("User-Agent", "Mozilla/5.0")
                    .header("Accept", "application/json")
                    .GET()
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("CoinGecko 시세 조회 실패: symbol={}, status={}", symbol, response.statusCode());
                return null;
            }

            JsonNode arr = objectMapper.readTree(response.body());
            if (!arr.isArray() || arr.size() == 0) return null;

            JsonNode coin = arr.get(0);
            for (JsonNode item : arr) {
                if (s.equalsIgnoreCase(item.path("symbol").asText(""))) {
                    coin = item;
                    break;
                }
            }

            double price = coin.path("current_price").asDouble(Double.NaN);
            if (Double.isNaN(price)) return null;

            double rateNum = coin.path("price_change_percentage_24h").asDouble(Double.NaN);
            String changeRate = Double.isNaN(rateNum) ? null : String.format(java.util.Locale.US, "%.2f", rateNum);
            String sign = null;
            if (!Double.isNaN(rateNum)) {
                if (rateNum > 0) sign = "2";
                else if (rateNum < 0) sign = "5";
                else sign = "3";
            }

            String priceStr = String.format(java.util.Locale.US, "%.2f", price);
            String time = coin.path("last_updated").asText(null);

            QuoteDtos.QuoteMessage quote = new QuoteDtos.QuoteMessage(
                    normalizeSymbol(symbol),
                    market,
                    "COINGECKO",
                    priceStr,
                    changeRate,
                    sign,
                    coin.path("total_volume").isMissingNode() ? null : coin.path("total_volume").asText(null),
                    time,
                    null
            );

            System.out.println("[COINGECKO QUOTE] symbol=" + symbol + " price=" + priceStr + " changeRate=" + changeRate);
            log.info("[COINGECKO QUOTE] symbol={} price={} changeRate={}", symbol, priceStr, changeRate);
            return quote;
        } catch (Exception e) {
            log.warn("CoinGecko 시세 조회 중 오류: symbol={}, market={}", symbol, market, e);
            return null;
        }
    }

    private String toYahooSymbol(String symbol, String market) {
        String s = normalizeSymbol(symbol);
        String m = normalizeMarket(market);
        if (s.isBlank()) return null;
        return switch (m) {
            case "KOSPI" -> s + ".KS";
            case "KOSDAQ" -> s + ".KQ";
            case "US", "NASDAQ", "NYSE", "AMEX" -> s;
            default -> s;
        };
    }
    private void handleMessage(String message) {
        if (message == null || message.isBlank()) return;

        // JSON control message (subscription ack / pingpong etc.)
        if (message.startsWith("{")) {
            handleJsonMessage(message);
            return;
        }

        // Pipe-delimited realtime data: encryptFlag|trId|count|data
        handlePipeMessage(message);
    }

    private void handleJsonMessage(String message) {
        try {
            System.out.println("[KIS WS JSON] " + message);
            JsonNode root = objectMapper.readTree(message);
            JsonNode header = root.path("header");
            String trId = header.path("tr_id").asText("");
            String msgCd = header.path("msg_cd").asText("");
            String msg1 = header.path("msg1").asText("");
            log.info("KIS WS control: trId={}, msgCd={}, msg1={}", trId, msgCd, msg1);

            // pingpong 대응
            if ("PINGPONG".equalsIgnoreCase(trId)) {
                // KIS pingpong은 수신한 메시지를 그대로 돌려주면 됨. 연결은 listener가 관리.
                for (SessionEntry session : sessionsByTrId.values()) {
                    if (session.webSocket != null && session.connected.get()) {
                        try {
                            session.webSocket.sendText(message, true);
                        } catch (Exception ignored) {
                        }
                    }
                }
            }
        } catch (Exception e) {
            log.warn("KIS WS JSON 메시지 파싱 실패: {}", message, e);
        }
    }

    private void handlePipeMessage(String message) {
        try {
            System.out.println("[KIS WS RAW] " + message);
            String[] parts = message.split("\\|", 4);
            if (parts.length < 4) {
                log.debug("KIS WS pipe 메시지 형식이 예상과 다름: {}", message);
                return;
            }

            String encryptFlag = parts[0];
            String trId = parts[1];
            String countStr = parts[2];
            String data = parts[3];

            // 암호화(1) 데이터는 복호화 키가 필요하므로 여기서는 raw 저장만 안내
            if ("1".equals(encryptFlag)) {
                log.warn("KIS WS 암호화 메시지 수신(trId={}). 복호화 설정이 필요합니다.", trId);
                System.out.println("[KIS WS] 암호화 메시지 수신(trId=" + trId + ") - 복호화 설정 필요");
                return;
            }

            int count = 1;
            try {
                count = Integer.parseInt(countStr);
            } catch (NumberFormatException ignored) {
            }

            String[] records = data.split("\\^");
            if ("H0STCNT0".equals(trId)) {
                parseDomestic(records, count, trId, message);
            } else if ("HDFSCNT0".equals(trId)) {
                parseOverseas(records, count, trId, message);
            } else {
                log.debug("KIS WS 미지원 trId 수신: {}", trId);
                System.out.println("[KIS WS] 미지원 trId 수신: " + trId);
            }
        } catch (Exception e) {
            log.warn("KIS WS pipe 메시지 처리 실패", e);
        }
    }

    private void parseDomestic(String[] f, int count, String trId, String raw) {
        // H0STCNT0 (국내주식 실시간체결가) 주요 필드
        // 0: MKSC_SHRN_ISCD(종목코드), 1: STCK_CNTG_HOUR(체결시간), 2: STCK_PRPR(현재가)
        // 3: PRDY_VRSS_SIGN(전일대비부호), 4: PRDY_VRSS(전일대비), 5: PRDY_CTRT(전일대비율)
        // 12: CNTG_VOL(체결량)
        if (f.length < 6) return;
        String symbol = f[0];
        String time = f[1];
        String price = f[2];
        String sign = f[3];
        String changeRate = f[5];
        String volume = f.length > 12 ? f[12] : null;

        QuoteDtos.QuoteMessage quote = new QuoteDtos.QuoteMessage(
                symbol,
                "DOMESTIC",
                trId,
                price,
                changeRate,
                sign,
                volume,
                time,
                raw
        );
        latestByKey.put(key("DOMESTIC", symbol), quote);
        // 편의상 KOSPI/KOSDAQ 키로도 조회 가능하게 별도 market 없이도 조회되도록 저장
        latestByKey.put(key("", symbol), quote);
        snapshotFetchedAt.remove(key("DOMESTIC", symbol));
        snapshotFetchedAt.remove(key("", symbol));

        String line = "[KIS QUOTE][DOMESTIC] symbol=" + symbol + " price=" + price + " changeRate=" + changeRate + " sign=" + sign + " volume=" + volume + " time=" + time;
        System.out.println(line);
        log.info(line);
    }

    private void parseOverseas(String[] f, int count, String trId, String raw) {
        // HDFSCNT0 (해외주식 실시간체결가) 주요 필드(일반적인 레이아웃)
        // 0: RSYM(실시간종목코드), 1: SYMB(종목코드), 2: ZDIV(소수점자리수), 3: TYMD(현지영업일자)
        // 4: XYMD(현지일자), 5: XHMS(현지시간), 6: KYMD(한국일자), 7: KHMS(한국시간)
        // 8: OPEN(시가), 9: HIGH(고가), 10: LOW(저가), 11: LAST(현재가), 12: SIGN(대비구분)
        // 13: DIFF(전일대비), 14: RATE(등락율)
        if (f.length < 15) return;
        String symbol = f.length > 1 && !f[1].isBlank() ? f[1] : f[0];
        String time = f.length > 7 ? f[7] : (f.length > 5 ? f[5] : null);
        String price = f[11];
        String sign = f[12];
        String changeRate = f[14];
        String volume = f.length > 15 ? f[15] : null;

        QuoteDtos.QuoteMessage quote = new QuoteDtos.QuoteMessage(
                symbol,
                "US",
                trId,
                price,
                changeRate,
                sign,
                volume,
                time,
                raw
        );
        latestByKey.put(key("US", symbol), quote);
        snapshotFetchedAt.remove(key("US", symbol));

        String line = "[KIS QUOTE][US] symbol=" + symbol + " price=" + price + " changeRate=" + changeRate + " sign=" + sign + " volume=" + volume + " time=" + time;
        System.out.println(line);
        log.info(line);
    }

    private static class SessionEntry {
        final String trId;
        final AtomicBoolean connected;
        volatile WebSocket webSocket;
        volatile String approvalKey;
        final java.util.Set<String> subscribedKeys = ConcurrentHashMap.newKeySet();
        final ConcurrentHashMap<String, String> symbolAlias = new ConcurrentHashMap<>();

        SessionEntry(String trId, AtomicBoolean connected) {
            this.trId = trId;
            this.connected = connected;
        }
    }
}
