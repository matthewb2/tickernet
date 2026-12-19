package kr.tickernet.api.comment.service;

import kr.tickernet.api.comment.dto.CommentDtos;
import kr.tickernet.api.comment.entity.TickerCommentEntity;
import kr.tickernet.api.comment.repository.TickerCommentRepository;
import kr.tickernet.api.common.exception.BusinessException;
import kr.tickernet.api.common.exception.ErrorCode;
import kr.tickernet.api.user.entity.UserEntity;
import kr.tickernet.api.user.repository.UserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.List;

@Service
public class TickerCommentService {

    private static final ZoneId KST = ZoneId.of("Asia/Seoul");
    private static final DateTimeFormatter FMT = DateTimeFormatter.ISO_OFFSET_DATE_TIME;

    private final TickerCommentRepository commentRepository;
    private final UserRepository userRepository;
    private final Clock utcClock;

    public TickerCommentService(TickerCommentRepository commentRepository, UserRepository userRepository, Clock utcClock) {
        this.commentRepository = commentRepository;
        this.userRepository = userRepository;
        this.utcClock = utcClock;
    }

    @Transactional(readOnly = true)
    public CommentDtos.CommentListResponse list(String symbol, String market) {
        String sym = normalizeSymbol(symbol);
        String mk = normalizeMarket(market);
        List<CommentDtos.CommentItem> items = commentRepository
                .findBySymbolAndMarketOrderByCreatedAtAscIdAsc(sym, mk)
                .stream()
                .map(this::toDto)
                .toList();
        return new CommentDtos.CommentListResponse(items);
    }

    @Transactional
    public CommentDtos.CommentItem create(Long userId, CommentDtos.CreateCommentRequest req) {
        String sym = normalizeSymbol(req.symbol());
        String mk = normalizeMarket(req.market());
        if (sym.isBlank()) throw new BusinessException(ErrorCode.INVALID_REQUEST, "symbol은 필수입니다.");
        if (mk.isBlank()) mk = "KOSPI";

        if (req.parentId() != null) {
            TickerCommentEntity parent = commentRepository.findById(req.parentId())
                    .orElseThrow(() -> new BusinessException(ErrorCode.INVALID_REQUEST, "부모 댓글을 찾을 수 없습니다."));
            // 부모가 같은 종목인지 확인
            if (!sym.equalsIgnoreCase(parent.getSymbol()) || !mk.equalsIgnoreCase(parent.getMarket())) {
                throw new BusinessException(ErrorCode.INVALID_REQUEST, "부모 댓글의 종목이 일치하지 않습니다.");
            }
        }

        String role = normalizeRole(req.role());
        String authorName = resolveAuthorName(userId, req.authorName(), role);
        Double returnRate = "AI".equals(role) ? null : req.returnRate();

        TickerCommentEntity entity = TickerCommentEntity.create(
                sym,
                mk,
                userId,
                req.parentId(),
                authorName,
                role,
                returnRate,
                req.content().trim(),
                Instant.now(utcClock)
        );
        return toDto(commentRepository.save(entity));
    }

    private String resolveAuthorName(Long userId, String requestedName, String role) {
        if ("AI".equals(role)) {
            return "TickerNet 🧚 AI";
        }
        if (userId != null) {
            return userRepository.findById(userId)
                    .map(UserEntity::getName)
                    .filter(n -> n != null && !n.isBlank())
                    .orElse("투자자");
        }
        if (requestedName != null && !requestedName.isBlank()) {
            return requestedName.trim();
        }
        return "투자자";
    }

    private String normalizeRole(String role) {
        if (role == null) return "USER";
        String r = role.trim().toUpperCase();
        return "AI".equals(r) ? "AI" : "USER";
    }

    private String normalizeSymbol(String symbol) {
        return symbol == null ? "" : symbol.trim().toUpperCase();
    }

    private String normalizeMarket(String market) {
        return market == null ? "" : market.trim().toUpperCase();
    }

    private CommentDtos.CommentItem toDto(TickerCommentEntity e) {
        String createdAt = e.getCreatedAt() == null ? null : FMT.format(e.getCreatedAt().atZone(KST));
        return new CommentDtos.CommentItem(
                e.getId(),
                e.getParentId(),
                e.getSymbol(),
                e.getMarket(),
                e.getAuthorName(),
                e.getRole(),
                e.getReturnRate(),
                e.getContent(),
                createdAt
        );
    }
}
