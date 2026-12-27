import { describe, expect, it } from "vitest";
import { readRatings } from "../server/ratings";

const hit = (url: string, title: string, content = "") => ({ url, title, content });

describe("employee ratings", () => {
  it("reads both sites for exactly this company", () => {
    const hits = [
      hit("https://www.ambitionbox.com/reviews/muthoot-microfin-reviews", "Muthoot Microfin Reviews | Rated 4.2/5"),
      hit("https://www.ambitionbox.com/reviews/muthoot-finance-reviews/pune-location", "Rated 4.9/5"),
      hit("https://www.ambitionbox.com/reviews/muthoot-finance-reviews?page=2", "Muthoot Finance Reviews | Rated 3.7/5 | AmbitionBox", "based on 6.2k reviews"),
      hit("https://www.glassdoor.co.in/Reviews/Muthoot-Finance-Reviews-E123.htm", "Muthoot Finance Reviews", "rating of 4.0 out of 5 stars, based on 62 company reviews"),
    ];
    expect(readRatings(hits, ["Muthoot Finance Ltd"]).map((x) => [x.site, x.rating, x.reviews])).toEqual([
      ["AmbitionBox", 3.7, "6.2k"],
      ["Glassdoor", 4, "62"],
    ]);
    expect(readRatings(hits, ["Muthoot"])).toEqual([]);
  });
});
