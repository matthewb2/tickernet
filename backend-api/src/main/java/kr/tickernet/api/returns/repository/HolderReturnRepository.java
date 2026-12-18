package kr.tickernet.api.returns.repository;

import kr.tickernet.api.returns.entity.HolderReturnEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;

public interface HolderReturnRepository extends JpaRepository<HolderReturnEntity, Long> {

    List<HolderReturnEntity> findBySymbolOrderByCreatedAtDesc(String symbol);

    long countBySymbol(String symbol);

    @Query("select avg(h.returnRate) from HolderReturnEntity h where h.symbol = :symbol")
    BigDecimal findAverageReturnRateBySymbol(@Param("symbol") String symbol);
}
