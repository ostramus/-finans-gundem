
const SOURCES = [
  {
    name: "JPMorgan",
    category: "JPMorgan",
    url: "https://jpmorganchaseco.gcs-web.com/rss/news-releases.xml"
  },
  {
    name: "Federal Reserve",
    category: "Merkez Bankaları",
    url: "https://www.federalreserve.gov/feeds/press_all.xml"
  },
  {
    name: "ECB",
    category: "Merkez Bankaları",
    url: "https://www.ecb.europa.eu/rss/press.html"
  },
  {
    name: "Bloomberg",
    category: "Dünya Piyasaları",
    url: "https://feeds.bloomberg.com/markets/news.rss"
  },
  {
    name: "Bloomberg Ekonomi",
    category: "Ekonomi",
    url: "https://feeds.bloomberg.com/economics/news.rss"
  },
  {
    name: "CNBC Finans",
    category: "Finans",
    url: "https://www.cnbc.com/id/10000664/device/rss/rss.html"
  },
  {
    name: "CNBC Yatırım",
    category: "Yatırım",
    url: "https://www.cnbc.com/id/15839069/device/rss/rss.html"
  },
  {
    name: "Reuters",
    category: "Dünya Piyasaları",
    url: "https://news.google.com/rss/search?q=site%3Areuters.com%2Fbusiness+OR+site%3Areuters.com%2Fmarkets&hl=en-US&gl=US&ceid=US%3Aen"
  }
];

const FINANCE_WORDS = [
  "economy", "economic", "finance", "financial",
  "market", "markets", "stock", "stocks", "shares",
  "investment", "investor", "investors",
  "bank", "banking", "jpmorgan", "chase",
  "federal reserve", "central bank", "interest rate",
  "inflation", "deflation", "recession", "gdp",
  "bond", "bonds", "treasury", "yield", "debt",
  "credit", "loan", "currency", "forex",
  "dollar", "euro", "yen", "gold", "silver",
  "oil", "crude", "commodity", "commodities",
  "bitcoin", "cryptocurrency", "crypto",
  "ipo", "earnings", "revenue", "profit",
  "merger", "acquisition", "dividend", "fund",
  "etf", "trade", "tariff", "export", "import",
  "monetary policy", "fiscal policy", "wall street",
  "nasdaq", "s&p 500", "dow jones", "nikkei",
  "exchange rate", "employment report",
  "jobs report", "consumer prices", "producer prices",
  "retail sales", "housing market", "business outlook",
  "economic growth", "corporate results",
  "banking sector", "financial markets",
  "sanayi", "ekonomi", "finans", "borsa",
  "faiz", "enflasyon", "dolar", "euro", "altın",
  "petrol", "yatırım", "banka", "hisse",
  "tahvil", "merkez bankası", "ihracat",
  "ithalat", "büyüme", "işsizlik", "gelir",
  "kâr", "zarar", "kripto", "ekonomik"
];

const EXCLUDED_WORDS = [
  "weather", "storm", "hurricane", "rain forecast",
  "snow forecast", "flight disruption", "travel chaos",
  "football", "soccer", "basketball", "tennis",
  "celebrity", "movie", "film", "box office",
  "music", "fashion", "restaurant", "recipe",
  "entertainment", "cinema", "tv show", "sports",
  "horoscope", "lottery", "video", "watch live",
  "newsletter", "podcast", "christmas wishes",
  "prediction markets", "chelsea clock",
  "stock movers", "what to watch"
];

function clean(value = "") {
  return value
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => {
      try {
        return String.fromCodePoint(Number(n));
      } catch {
        return "";
      }
    })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => {
      try {
        return String.fromCodePoint(parseInt(n, 16));
      } catch {
        return "";
      }
    })
    .replace(/\s+/g, " ")
    .trim();
}

function getTag(block, tag) {
  const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(
    new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${escaped}>`, "i")
  );

  return match ? clean(match[1]) : "";
}

function getLink(block) {
  const atomLink = block.match(
    /<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i
  );

  if (atomLink) return atomLink[1].trim();

  return getTag(block, "link");
}

function parseFeed(xml, source) {
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];

  return blocks.map(block => {
    const title = getTag(block, "title");
    const summary =
      getTag(block, "description") ||
      getTag(block, "summary") ||
      getTag(block, "content:encoded") ||
      getTag(block, "content");

    const rawDate =
      getTag(block, "pubDate") ||
      getTag(block, "published") ||
      getTag(block, "updated") ||
      getTag(block, "dc:date");

    const parsedDate = rawDate ? Date.parse(rawDate) : NaN;

    return {
      title,
      summary: summary.slice(0, 1200),
      source: source.name,
      category: source.category,
      publishedAt: Number.isFinite(parsedDate)
        ? new Date(parsedDate).toISOString()
        : new Date().toISOString(),
      url: getLink(block)
    };
  }).filter(item =>
    item.title &&
    item.url &&
    /^https?:\/\//i.test(item.url)
  );
}

function isFinancial(item) {
  const title = item.title.toLowerCase();
  const text = `${item.title} ${item.summary}`.toLowerCase();
  const url = item.url.toLowerCase();

  if (
    EXCLUDED_WORDS.some(word => text.includes(word)) ||
    url.includes("/video") ||
    url.includes("/newsletter") ||
    url.includes("/podcast")
  ) {
    return false;
  }

  const titleHasFinance = FINANCE_WORDS.some(word =>
    title.includes(word)
  );

  const textHasFinance = FINANCE_WORDS.some(word =>
    text.includes(word)
  );

  // JPMorgan ve merkez bankalarının resmi açıklamaları korunur.
  if (
    item.source === "JPMorgan" ||
    item.source === "Federal Reserve" ||
    item.source === "ECB"
  ) {
    return textHasFinance;
  }

  // Diğer kaynaklarda haberin başlığı veya içeriği
  // doğrudan ekonomi ve finansla ilgili olmalı.
  return titleHasFinance || (
    textHasFinance &&
    item.summary.length > 100
  );
}

async function translateToTurkish(text) {
  if (!text || !text.trim()) return "";

  const endpoint = new URL(
    "https://translate.googleapis.com/translate_a/single"
  );

  endpoint.searchParams.set("client", "gtx");
  endpoint.searchParams.set("sl", "auto");
  endpoint.searchParams.set("tl", "tr");
  endpoint.searchParams.set("dt", "t");
  endpoint.searchParams.set("q", text);

  const response = await fetch(endpoint, {
    signal: AbortSignal.timeout(12000)
  });

  if (!response.ok) {
    throw new Error("Çeviri servisi yanıt vermedi");
  }

  const data = await response.json();

  return (data[0] || [])
    .map(part => part[0] || "")
    .join("")
    .trim();
}

async function translateItem(item) {
  try {
    // Başlık ve özet ayrı çevrilir.
    const [title, summary] = await Promise.all([
      translateToTurkish(item.title),
      item.summary
        ? translateToTurkish(item.summary)
        : Promise.resolve("")
    ]);

    if (!title) return null;

    return {
      ...item,
      title,
      summary
    };
  } catch {
    // Çeviri başarısızsa İngilizce haber gösterilmez.
    return null;
  }
}

async function getNews() {
  const results = await Promise.all(
    SOURCES.map(async source => {
      try {
        const response = await fetch(source.url, {
          headers: {
            "User-Agent": "Mozilla/5.0 FinansGundem/1.0"
          },
          signal: AbortSignal.timeout(12000)
        });

        if (!response.ok) return [];

        const xml = await response.text();
        return parseFeed(xml, source);
      } catch {
        return [];
      }
    })
  );

  const unique = new Map();

  results.flat()
    .filter(isFinancial)
    .forEach(item => {
      const key = item.url.split("?")[0];

      if (!unique.has(key)) {
        unique.set(key, item);
      }
    });

  const articles = [...unique.values()]
    .sort((a, b) =>
      new Date(b.publishedAt) - new Date(a.publishedAt)
    )
    .slice(0, 25);

  const translated = [];

  // Beş haberlik gruplar halinde çeviri.
  for (let i = 0; i < articles.length; i += 5) {
    const batch = await Promise.all(
      articles.slice(i, i + 5).map(translateItem)
    );

    translated.push(...batch.filter(Boolean));
  }

  return translated.sort((a, b) =>
    new Date(b.publishedAt) - new Date(a.publishedAt)
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/news") {
      try {
        const news = await getNews();

        return new Response(JSON.stringify(news), {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": "*",
            "Cache-Control": "public, max-age=300"
          }
        });
      } catch (error) {
        return new Response(JSON.stringify({
          error: "Haberler şu anda alınamadı."
        }), {
          status: 500,
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Access-Control-Allow-Origin": "*"
          }
        });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
