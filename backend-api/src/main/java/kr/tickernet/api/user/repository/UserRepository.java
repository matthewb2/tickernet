package kr.tickernet.api.user.repository;

import kr.tickernet.api.user.entity.UserEntity;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.Optional;

public interface UserRepository extends JpaRepository<UserEntity, Long>, JpaSpecificationExecutor<UserEntity> {
    Optional<UserEntity> findByEmailAndLoginType(String email, String loginType);
    Optional<UserEntity> findByEmail(String email);
    Optional<UserEntity> findByProviderAccountId(String providerAccountId);
    boolean existsByEmailAndLoginType(String email, String loginType);
}
