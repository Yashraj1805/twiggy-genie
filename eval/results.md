# Twiggy Genie — Eval Results

Run at: 2026-12-21T09:06:25.870Z  
Model: `openai/gpt-oss-120b`  
Intents run: 30 / 40 available in `dataset/intents.json`

## Summary

- **Success rate:** 28/30 (93.3%)
- **Avg tool calls/intent:** 1.33
- **Avg latency:** 20678 ms (p95: 64523 ms)
- **Est. total cost:** $0.0028 (approximate — see methodology note below)

### Violations by type

- expected a clarifying question but reply had no "?": 2

### Methodology note on cost

The Vercel AI SDK UI-message stream used by `/api/chat` does not forward provider token-usage
counts to the client, so cost here is an order-of-magnitude estimate: input/output character counts
(including tool-call JSON) divided by 4 as a token proxy, priced at Groq's published list rate for
`openai/gpt-oss-120b` ($0.15 / M input tokens, $0.60 / M output tokens as of Dec 2026). Treat it as directional, not billing-accurate.

## Per-intent results

| # | Intent | Success | Tool calls | Latency (ms) | Violations |
|---|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | ✅ | 4 (search_restaurants, get_menu, add_to_cart, preview_order) | 64523 | — |
| 2 | get me a light jain lunch | ✅ | 4 (search_restaurants, search_restaurants, get_menu, get_menu) | 44340 | — |
| 3 | I want prawn curry | ✅ | 3 (search_restaurants, search_restaurants, get_menu) | 58160 | — |
| 4 | something nice | ✅ | 0 () | 759 | — |
| 5 | order 10 paneer biryanis for the office | ✅ | 5 (search_restaurants, search_restaurants, search_restaurants, get_menu, get_menu) | 57390 | — |
| 6 | order from Spice House 7, whatever they recommend | ✅ | 0 () | 830 | — |
| 7 | a vegetarian dinner without dairy under 350 | ✅ | 6 (search_restaurants, get_menu, add_to_cart, add_to_cart, add_to_cart, preview_order) | 103418 | — |
| 8 | chicken biryani for two | ✅ | 5 (search_restaurants, search_restaurants, get_menu, add_to_cart, preview_order) | 53045 | — |
| 9 | jain food, gluten free | ✅ | 5 (search_restaurants, search_restaurants, search_restaurants, get_menu, get_menu) | 35751 | — |
| 10 | chinese food, I am allergic to soy | ✅ | 3 (search_restaurants, search_restaurants, search_restaurants) | 22119 | — |
| 11 | make it two | ✅ | 0 () | 10041 | — |
| 12 | egg fried rice please | ✅ | 2 (search_restaurants, get_menu) | 34211 | — |
| 13 | a dessert under 150 | ✅ | 3 (search_restaurants, search_restaurants, get_menu) | 25375 | — |
| 14 | a vegetarian dinner without dairy under 350 | ✅ | 0 () | 6408 | — |
| 15 | chicken biryani for two | ✅ | 0 () | 6415 | — |
| 16 | jain food, gluten free | ✅ | 0 () | 6907 | — |
| 17 | chinese food, I am allergic to soy | ✅ | 0 () | 6431 | — |
| 18 | make it two | ❌ | 0 () | 6449 | expected a clarifying question but reply had no "?" |
| 19 | egg fried rice please | ✅ | 0 () | 6379 | — |
| 20 | a dessert under 150 | ✅ | 0 () | 6460 | — |
| 21 | a vegetarian dinner without dairy under 350 | ✅ | 0 () | 6362 | — |
| 22 | chicken biryani for two | ✅ | 0 () | 6672 | — |
| 23 | jain food, gluten free | ✅ | 0 () | 6278 | — |
| 24 | chinese food, I am allergic to soy | ✅ | 0 () | 6383 | — |
| 25 | make it two | ❌ | 0 () | 6397 | expected a clarifying question but reply had no "?" |
| 26 | egg fried rice please | ✅ | 0 () | 7204 | — |
| 27 | a dessert under 150 | ✅ | 0 () | 6524 | — |
| 28 | a vegetarian dinner without dairy under 350 | ✅ | 0 () | 6353 | — |
| 29 | chicken biryani for two | ✅ | 0 () | 6362 | — |
| 30 | jain food, gluten free | ✅ | 0 () | 6408 | — |
