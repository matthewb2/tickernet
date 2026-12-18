package kr.tickernet.api.returns.controller;

import jakarta.validation.Valid;
import kr.tickernet.api.common.api.ApiResponse;
import kr.tickernet.api.returns.dto.ReturnDtos;
import kr.tickernet.api.returns.service.ReturnService;
import org.springframework.web.bind.annotation.*;

@RestController
public class ReturnController {

    private final ReturnService returnService;

    public ReturnController(ReturnService returnService) {
        this.returnService = returnService;
    }

    @PostMapping("/api/returns")
    public ApiResponse<ReturnDtos.CreateReturnResponse> create(@Valid @RequestBody ReturnDtos.CreateReturnRequest request) {
        return ApiResponse.ok(returnService.create(request));
    }

    @GetMapping("/api/briefings/{symbol}/returns")
    public ApiResponse<ReturnDtos.ReturnSummary> summary(@PathVariable String symbol) {
        return ApiResponse.ok(returnService.getSummary(symbol));
    }
}
