package kr.tickernet.api.recent.repository;

import kr.tickernet.api.recent.entity.RecentViewEntity;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface RecentViewRepository extends JpaRepository<RecentViewEntity, Long> {
    Optional<RecentViewEntity> findByUserIdAndSymbol(Long userId, String symbol);
    List<RecentViewEntity> findByUserIdOrderByViewedAtDesc(Long userId, Pageable pageable);
}
