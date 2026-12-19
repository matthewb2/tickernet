package kr.tickernet.api.comment.repository;

import kr.tickernet.api.comment.entity.TickerCommentEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TickerCommentRepository extends JpaRepository<TickerCommentEntity, Long> {
    List<TickerCommentEntity> findBySymbolAndMarketOrderByCreatedAtAscIdAsc(String symbol, String market);
}
