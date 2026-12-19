package kr.tickernet.api.notification.repository;

import kr.tickernet.api.notification.entity.NotificationEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface NotificationRepository extends JpaRepository<NotificationEntity, Long> {

    long countByUserIdAndReadFalse(Long userId);

    List<NotificationEntity> findTop15ByUserIdOrderByIdDesc(Long userId);

    @Modifying(clearAutomatically = true)
    @Query("UPDATE NotificationEntity n SET n.read = true, n.readAt = :now WHERE n.id = :id AND n.userId = :userId AND n.read = false")
    int markRead(@Param("id") Long id, @Param("userId") Long userId, @Param("now") Instant now);

    @Modifying(clearAutomatically = true)
    @Query("UPDATE NotificationEntity n SET n.read = true, n.readAt = :now WHERE n.userId = :userId AND n.read = false")
    int markAllRead(@Param("userId") Long userId, @Param("now") Instant now);
}
