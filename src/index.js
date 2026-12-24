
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
    name: "Reuters Business",
    category: "Dünya Piyasaları",
    url: "https://news.google.com/rss/search?q=when:24h+site:reuters.com/business&ceid=US:en&hl=en-US&gl=US"
  },
  {
    name: "Reuters Markets",
    category: "Borsalar",
    url: "https://news.google.com/rss/search?q=when:7d+site:reuters.com/markets&ceid=US:en&hl=en-US&gl=US"
  }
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

function tag(block, name) {
  const re = new RegExp(
    `<(?:\\w+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:\\w+:)?${name}\\s*>`,
    "i"
  );

  return clean(block.match(re)?.[1] || "");
}

function parseFeed(xml, source) {
  const blocks = [
    ...xml.matchAll(
      /<(item|entry)\b[^>]*>([\s\S]*?)<\/\1>/gi
    )
  ];

  return blocks.map(match => {
    const block = match[2];

    let link = tag(block, "link");

    if (!link) {
      const href = block.match(
        /<link\b[^>]*href=["']([^"']+)["']/i
      );

      link = href?.[1] || "";
    }

    const title = tag(block, "title");

    const summary =
      tag(block, "description") ||
      tag(block, "summary") ||
      tag(block, "content");

    const published =
      tag(block, "pubDate") ||
      tag(block, "published") ||
      tag(block, "updated");

    if (!title || !link) return null;

    const date = published
      ? new Date(published)
      : new Date();

    return {
      title,
      summary: summary.slice(0, 600),
      category: source.category,
      source: source.name,
      publishedAt: isNaN(date.getTime())
        ? new Date().toISOString()
        : date.toISOString(),
      url: link
    };
  }).filter(Boolean);
}

async function getNews(source) {
  try {
    const response = await fetch(source.url, {
      headers: {
        "User-Agent": "Mozilla/5.0 FinansGundem/1.0",
        "Accept": "application/rss+xml, application/xml, text/xml"
      },
      signal: AbortSignal.timeout(12000)
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const xml = await response.text();

    return parseFeed(xml, source);
  } catch (error) {
    console.error(
      `Haber kaynağı hatası: ${source.name}`,
      error.message
    );

    return [];
  }
}

async function newsResponse() {
  const results = await Promise.all(
    SOURCES.map(getNews)
  );

  const unique = new Map();

  for (const article of results.flat()) {
    const key = article.url || article.title;

    if (!unique.has(key)) {
      unique.set(key, article);
    }
  }

  const news = [...unique.values()]
    .sort((a, b) =>
      new Date(b.publishedAt) -
      new Date(a.publishedAt)
    )
    .slice(0, 100);

  return new Response(JSON.stringify(news), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "Access-Control-Allow-Origin": "*"
    }
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/api/news") {
      if (request.method === "OPTIONS") {
        return new Response(null, {
          headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, OPTIONS"
          }
        });
      }

      if (request.method !== "GET") {
        return new Response("Method Not Allowed", {
          status: 405
        });
      }

      return newsResponse();
    }

    return env.ASSETS.fetch(request);
  }
};
