package kr.tickernet.api.quote.controller;

import jakarta.validation.Valid;
import kr.tickernet.api.common.api.ApiResponse;
import kr.tickernet.api.quote.dto.QuoteDtos;
import kr.tickernet.api.quote.service.KisQuoteService;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/quotes")
public class QuoteController {

    private final KisQuoteService kisQuoteService;

    public QuoteController(KisQuoteService kisQuoteService) {
        this.kisQuoteService = kisQuoteService;
    }

    @PostMapping("/subscribe")
    public ApiResponse<QuoteDtos.QuoteStatus> subscribe(@Valid @RequestBody QuoteDtos.SubscribeRequest request) {
        return ApiResponse.ok(kisQuoteService.subscribe(request.symbol(), request.market()));
    }

    @GetMapping("/{symbol}")
    public ApiResponse<QuoteDtos.QuoteStatus> status(
            @PathVariable String symbol,
            @RequestParam(required = false, defaultValue = "") String market
    ) {
        return ApiResponse.ok(kisQuoteService.getStatus(symbol, market));
    }
}
