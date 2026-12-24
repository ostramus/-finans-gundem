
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
  "econom", "finance", "financial", "market", "stock", "share",
  "invest", "bank", "banking", "jpmorgan", "chase", "fed",
  "federal reserve", "ecb", "central bank", "interest rate",
  "inflation", "deflation", "recession", "growth", "gdp",
  "bond", "treasury", "yield", "debt", "credit", "loan",
  "currency", "forex", "dollar", "euro", "yen", "gold",
  "silver", "oil", "crude", "energy", "commodity", "bitcoin",
  "crypto", "ipo", "earnings", "revenue", "profit", "loss",
  "merger", "acquisition", "dividend", "fund", "etf",
  "trade", "tariff", "export", "import", "fiscal",
  "monetary", "business", "corporate", "wall street",
  "nasdaq", "s&p", "dow", "nikkei", "bist", "exchange",
  "employment", "jobs report", "consumer prices",
  "producer prices", "housing market", "retail sales",
  "sanayi", "ekonomi", "finans", "borsa", "faiz",
  "enflasyon", "dolar", "euro", "altın", "petrol",
  "yatırım", "banka", "şirket", "hisse", "tahvil",
  "merkez bankası", "ihracat", "ithalat", "büyüme",
  "işsizlik", "gelir", "kâr", "zarar", "kripto"
];

const EXCLUDED_WORDS = [
  "weather", "storm", "hurricane", "rain forecast",
  "football", "soccer", "basketball", "celebrity",
  "movie", "film", "box office", "music", "fashion",
  "holiday travel", "restaurant", "recipe", "entertainment",
  "cinema", "tv show", "sports"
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
    .replace(/&#(\d+);/g, (_, n) =>
      String.fromCodePoint(Number(n))
    )
    .replace(/&#x([0-9a-f]+);/gi, (_, n) =>
      String.fromCodePoint(parseInt(n, 16))
    )
    .replace(/\s+/g, " ")
    .trim();
}

function getTag(block, tag) {
  const escaped = tag.replace(":", "\\:");
  const match = block.match(
    new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, "i")
  );
  return match ? clean(match[1]) : "";
}

function parseFeed(xml, source) {
  const blocks = xml.match(/<(item|entry)\b[\s\S]*?<\/\1>/gi) || [];

  return blocks.map(block => {
    let url = getTag(block, "link");

    if (!url) {
      const linkMatch = block.match(/<link[^>]+href=["']([^"']+)["']/i);
      if (linkMatch) url = linkMatch[1];
    }

    const title = getTag(block, "title");
    const summary =
      getTag(block, "description") ||
      getTag(block, "summary") ||
      getTag(block, "content:encoded") ||
      getTag(block, "content");

    const publishedAt =
      getTag(block, "pubDate") ||
      getTag(block, "published") ||
      getTag(block, "updated") ||
      getTag(block, "dc:date");

    return {
      title,
      summary,
      source: source.name,
      category: source.category,
      publishedAt: publishedAt
        ? new Date(publishedAt).toISOString()
        : new Date().toISOString(),
      url
    };
  }).filter(item =>
    item.title &&
    item.url &&
    item.url.startsWith("http") &&
    !isNaN(Date.parse(item.publishedAt))
  );
}

function isFinancial(item) {
  const text = `${item.title} ${item.summary}`.toLowerCase();

  if (EXCLUDED_WORDS.some(word => text.includes(word))) {
    return false;
  }

  return FINANCE_WORDS.some(word => text.includes(word));
}

async function translateToTurkish(text) {
  const endpoint = new URL(
    "https://translate.googleapis.com/translate_a/single"
  );

  endpoint.searchParams.set("client", "gtx");
  endpoint.searchParams.set("sl", "auto");
  endpoint.searchParams.set("tl", "tr");
  endpoint.searchParams.set("dt", "t");
  endpoint.searchParams.set("q", text);

  const response = await fetch(endpoint, {
    signal: AbortSignal.timeout(10000)
  });

  if (!response.ok) throw new Error("Çeviri başarısız");

  const data = await response.json();

  return (data[0] || [])
    .map(part => part[0] || "")
    .join("")
    .trim();
}

async function translateItem(item) {
  const separator = "\n|||OZET|||";
  const combined = `${item.title}${separator}${item.summary || ""}`;

  try {
    const translated = await translateToTurkish(combined);
    const parts = translated.split("|||OZET|||");

    if (!parts[0]?.trim()) return null;

    return {
      ...item,
      title: parts[0].trim(),
      summary: (parts[1] || "").trim()
    };
  } catch {
    // Türkçeye çevrilemeyen haber yayınlanmaz.
    return null;
  }
}

async function getNews() {
  const results = await Promise.all(
    SOURCES.map(async source => {
      try {
        const response = await fetch(source.url, {
          headers: { "User-Agent": "FinansGundem/1.0" },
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
      if (!unique.has(key)) unique.set(key, item);
    });

  const articles = [...unique.values()]
    .sort((a, b) =>
      new Date(b.publishedAt) - new Date(a.publishedAt)
    )
    .slice(0, 40);

  const translated = [];

  // Çevirileri beşerli gruplar halinde yap.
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
            "Content-Type": "application/json; charset=utf-8"
          }
        });
      }
    }

    return env.ASSETS.fetch(request);
  }
};
