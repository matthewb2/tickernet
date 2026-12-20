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
        return ApiResponse.ok(
                briefingCacheService.getIfFresh(market, symbol, refresh)
                        .orElseGet(() -> briefingCacheService.getOrLoad(market, symbol,
                                () -> briefingService.generate(symbol, name, market, price, changeRate)))
        );
    }
}
