package kr.tickernet.api.returns.service;

import kr.tickernet.api.returns.dto.ReturnDtos;
import kr.tickernet.api.returns.entity.HolderReturnEntity;
import kr.tickernet.api.returns.repository.HolderReturnRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

@Service
public class ReturnService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final DateTimeFormatter FMT = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private static final List<BucketDef> BUCKET_DEFS = List.of(
            new BucketDef("+10% 이상", 10.0, 999.0),
            new BucketDef("0% ~ +10%", 0.0, 10.0),
            new BucketDef("-15% ~ 0%", -15.0, 0.0),
            new BucketDef("-15% 이하", -999.0, -15.0)
    );

    private final HolderReturnRepository holderReturnRepository;
    private final Clock utcClock;

    public ReturnService(HolderReturnRepository holderReturnRepository, Clock utcClock) {
        this.holderReturnRepository = holderReturnRepository;
        this.utcClock = utcClock;
    }

    @Transactional
    public ReturnDtos.CreateReturnResponse create(ReturnDtos.CreateReturnRequest request) {
        String symbol = normalizeSymbol(request.symbol());
        Instant now = Instant.now(utcClock);

        HolderReturnEntity entity = HolderReturnEntity.create(
                symbol,
                request.returnRate(),
                normalizeNickname(request.nickname()),
                request.userId(),
                now
        );
        holderReturnRepository.save(entity);

        ReturnDtos.ReturnItem item = toItem(entity);
        ReturnDtos.ReturnSummary summary = getSummary(symbol);
        return new ReturnDtos.CreateReturnResponse(item, summary);
    }

    @Transactional(readOnly = true)
    public ReturnDtos.ReturnSummary getSummary(String rawSymbol) {
        String symbol = normalizeSymbol(rawSymbol);
        List<HolderReturnEntity> items = holderReturnRepository.findBySymbolOrderByCreatedAtDesc(symbol);

        long total = items.size();
        BigDecimal avg = BigDecimal.ZERO;
        if (total > 0) {
            BigDecimal sum = BigDecimal.ZERO;
            for (HolderReturnEntity item : items) {
                sum = sum.add(item.getReturnRate());
            }
            avg = sum.divide(BigDecimal.valueOf(total), 2, RoundingMode.HALF_UP);
        }

        List<ReturnDtos.ReturnBucket> buckets = new ArrayList<>();
        for (BucketDef def : BUCKET_DEFS) {
            long count = 0;
            for (HolderReturnEntity item : items) {
                double value = item.getReturnRate().doubleValue();
                // Frontend logic: myReturn >= b.minRate && myReturn < b.maxRate
                if (value >= def.minRate && value < def.maxRate) {
                    count++;
                }
            }
            double percentage = total == 0 ? 0.0 : round1((count * 100.0) / total);
            buckets.add(new ReturnDtos.ReturnBucket(def.label, percentage, def.minRate, def.maxRate, count));
        }

        // Ensure percentages sum to 100 when there is data (adjust largest bucket)
        if (total > 0) {
            double sumPct = 0.0;
            for (ReturnDtos.ReturnBucket b : buckets) sumPct += b.percentage();
            double diff = round1(100.0 - sumPct);
            if (Math.abs(diff) >= 0.1) {
                int maxIdx = 0;
                for (int i = 1; i < buckets.size(); i++) {
                    if (buckets.get(i).count() > buckets.get(maxIdx).count()) maxIdx = i;
                }
                ReturnDtos.ReturnBucket b = buckets.get(maxIdx);
                buckets.set(maxIdx, new ReturnDtos.ReturnBucket(b.label(), round1(b.percentage() + diff), b.minRate(), b.maxRate(), b.count()));
            }
        }

        return new ReturnDtos.ReturnSummary(symbol, total, avg, buckets);
    }

    private ReturnDtos.ReturnItem toItem(HolderReturnEntity e) {
        return new ReturnDtos.ReturnItem(
                e.getId(),
                e.getSymbol(),
                e.getReturnRate(),
                e.getNickname(),
                e.getStage(),
                e.getCreatedAt() == null ? null : FMT.format(e.getCreatedAt().atZone(KST))
        );
    }

    private String normalizeSymbol(String symbol) {
        if (symbol == null) return "";
        return symbol.trim().toUpperCase();
    }

    private String normalizeNickname(String nickname) {
        if (nickname == null) return null;
        String v = nickname.trim();
        return v.isEmpty() ? null : v;
    }

    private double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }

    private record BucketDef(String label, double minRate, double maxRate) {}
}
