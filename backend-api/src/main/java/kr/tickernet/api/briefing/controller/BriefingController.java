package kr.tickernet.api.briefing.controller;

import kr.tickernet.api.briefing.dto.BriefingDtos;
import kr.tickernet.api.briefing.service.BriefingService;
import kr.tickernet.api.common.api.ApiResponse;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/briefings")
public class BriefingController {

    private final BriefingService briefingService;

    public BriefingController(BriefingService briefingService) {
        this.briefingService = briefingService;
    }

    @GetMapping("/{symbol}")
    public ApiResponse<BriefingDtos.BriefingResponse> getBriefing(
            @PathVariable String symbol,
            @RequestParam(required = false, defaultValue = "") String name,
            @RequestParam(required = false, defaultValue = "") String market,
            @RequestParam(required = false, defaultValue = "") String price,
            @RequestParam(required = false, defaultValue = "") String changeRate
    ) {
        return ApiResponse.ok(briefingService.generate(symbol, name, market, price, changeRate));
    }
}
