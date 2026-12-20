package kr.tickernet.api.briefing.service;

import kr.tickernet.api.briefing.dto.BriefingDtos;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.Optional;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;

@Service
public class BriefingCacheService {
    private static final Logger log = LoggerFactory.getLogger(BriefingCacheService.class);
    private static final long TTL_MILLIS = 60_000L; // 60초

    private record Entry(BriefingDtos.BriefingResponse data, long expiresAtMillis) {}

    private final Map<String, Entry> cache = new ConcurrentHashMap<>();
    private final Map<String, CompletableFuture<BriefingDtos.BriefingResponse>> inFlight = new ConcurrentHashMap<>();

    public Optional<BriefingDtos.BriefingResponse> getIfFresh(String market, String symbol, boolean forceRefresh) {
        if (forceRefresh) return Optional.empty();
        String key = key(market, symbol);
        Entry entry = cache.get(key);
        if (entry != null && entry.expiresAtMillis > System.currentTimeMillis()) {
            log.info("[BRIEFING CACHE HIT] key={}", key);
            return Optional.of(entry.data);
        }
        if (entry != null) {
            cache.remove(key, entry);
        }
        return Optional.empty();
    }

    public BriefingDtos.BriefingResponse getOrLoad(String market, String symbol, Supplier<BriefingDtos.BriefingResponse> loader) {
        String key = key(market, symbol);
        CompletableFuture<BriefingDtos.BriefingResponse> future = inFlight.computeIfAbsent(key, k -> {
            log.info("[BRIEFING CACHE MISS] key={} (loading)", key);
            return CompletableFuture.supplyAsync(() -> {
                try {
                    return loader.get();
                } catch (RuntimeException e) {
                    throw e;
                }
            }).whenComplete((res, ex) -> {
                inFlight.remove(key);
                if (ex == null && res != null) {
                    cache.put(key, new Entry(res, System.currentTimeMillis() + TTL_MILLIS));
                    log.info("[BRIEFING CACHE PUT] key={}", key);
                } else {
                    log.warn("[BRIEFING CACHE LOAD FAILED] key={} err={}", key, ex == null ? "null" : ex.getMessage());
                }
            });
        });

        try {
            return future.join();
        } catch (CompletionException e) {
            Throwable cause = e.getCause();
            if (cause instanceof RuntimeException re) throw re;
            throw new IllegalStateException("AI 브리핑 생성 중 오류가 발생했습니다.", cause);
        }
    }

    private String key(String market, String symbol) {
        String m = market == null ? "" : market.trim().toUpperCase();
        String s = symbol == null ? "" : symbol.trim().toUpperCase();
        return m + ":" + s;
    }
}
