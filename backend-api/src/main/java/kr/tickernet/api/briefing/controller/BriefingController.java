package kr.tickernet.api.briefing.controller;

import kr.tickernet.api.briefing.dto.BriefingDtos;
import kr.tickernet.api.briefing.service.BriefingCacheService;
import kr.tickernet.api.briefing.service.BriefingService;
import kr.tickernet.api.common.api.ApiResponse;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/briefings")
public class BriefingController {

    private final BriefingService briefingService;
    private final BriefingCacheService briefingCacheService;

    public BriefingController(BriefingService briefingService, BriefingCacheService briefingCacheService) {
        this.briefingService = briefingService;
        this.briefingCacheService = briefingCacheService;
    }

    @GetMapping("/{symbol}")
    public ApiResponse<BriefingDtos.BriefingResponse> getBriefing(
            @PathVariable String symbol,
            @RequestParam(required = false, defaultValue = "") String name,
            @RequestParam(required = false, defaultValue = "") String market,
            @RequestParam(required = false, defaultValue = "") String price,
            @RequestParam(required = false, defaultValue = "") String changeRate,
            @RequestParam(required = false, defaultValue = "false") boolean refresh
    ) {
        // 테스트 단계: 캐시 사용하지 않고 항상 새로 생성
        return ApiResponse.ok(briefingService.generate(symbol, name, market, price, changeRate));
    }
}
