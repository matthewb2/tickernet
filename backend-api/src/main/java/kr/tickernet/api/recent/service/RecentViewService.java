package kr.tickernet.api.recent.service;

import kr.tickernet.api.recent.dto.RecentViewDtos;
import kr.tickernet.api.recent.entity.RecentViewEntity;
import kr.tickernet.api.recent.repository.RecentViewRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Service
public class RecentViewService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final DateTimeFormatter FMT = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private final RecentViewRepository recentViewRepository;
    private final Clock utcClock;

    public RecentViewService(RecentViewRepository recentViewRepository, Clock utcClock) {
        this.recentViewRepository = recentViewRepository;
        this.utcClock = utcClock;
    }

    @Transactional
    public void save(Long userId, RecentViewDtos.SaveRecentViewRequest request) {
        String symbol = normalize(request.symbol());
        if (symbol.isEmpty()) return;
        String market = normalize(request.market());
        String name = trimToNull(request.name());
        Instant now = Instant.now(utcClock);

        RecentViewEntity entity = recentViewRepository.findByUserIdAndSymbol(userId, symbol)
                .orElse(null);
        if (entity != null) {
            entity.touch(market, name, now);
            return;
        }

        try {
            recentViewRepository.save(RecentViewEntity.create(userId, symbol, market, name, now));
        } catch (DataIntegrityViolationException e) {
            // race: already inserted
            RecentViewEntity existing = recentViewRepository.findByUserIdAndSymbol(userId, symbol).orElse(null);
            if (existing != null) existing.touch(market, name, now);
        }
    }

    @Transactional(readOnly = true)
    public RecentViewDtos.RecentViewListResponse list(Long userId, int limit) {
        int safeLimit = Math.min(Math.max(1, limit), 50);
        List<RecentViewDtos.RecentViewItem> items = recentViewRepository
                .findByUserIdOrderByViewedAtDesc(userId, PageRequest.of(0, safeLimit))
                .stream()
                .map(v -> new RecentViewDtos.RecentViewItem(
                        v.getSymbol(),
                        v.getMarket(),
                        v.getName(),
                        v.getViewedAt() == null ? null : FMT.format(v.getViewedAt().atZone(KST))
                ))
                .toList();
        return new RecentViewDtos.RecentViewListResponse(items);
    }

    private String normalize(String v) {
        return v == null ? "" : v.trim().toUpperCase();
    }

    private String trimToNull(String v) {
        if (v == null) return null;
        String t = v.trim();
        return t.isEmpty() ? null : t;
    }
}
