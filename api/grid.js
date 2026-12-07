export default async function handler(req, res) {
  const NOTION_KEY = process.env.NOTION_API_KEY;
  const DATABASE_ID = process.env.NOTION_DATABASE_ID;

  const headers = {
    Authorization: `Bearer ${NOTION_KEY}`,
    "Notion-Version": "2022-06-28",
    "Content-Type": "application/json",
  };

  // SAVE NEW ORDER WHEN TILES ARE DRAGGED & DROPPED
  if (req.method === "POST") {
    try {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      const orderedIds = body?.orderedIds || [];

      await Promise.all(
        orderedIds.map((pageId, index) =>
          fetch(`https://api.notion.com/v1/pages/${pageId}`, {
            method: "PATCH",
            headers,
            body: JSON.stringify({
              properties: {
                "Sort Order": { number: index + 1 },
              },
            }),
          })
        )
      );

      return res.status(200).json({ success: true });
    } catch (err) {
      return res.status(500).json({ error: err.message });
    }
  }

  // FETCH POSTS (SORTED BY SORT ORDER FIRST, THEN PUBLISH DATE)
  try {
    const queryRes = await fetch(
      `https://api.notion.com/v1/databases/${DATABASE_ID}/query`,
      {
        method: "POST",
        headers,
        body: JSON.stringify({
          sorts: [
            { property: "Sort Order", direction: "ascending" },
            { property: "Publish Date", direction: "descending" },
          ],
          page_size: 30,
        }),
      }
    );

    const queryData = await queryRes.json();
    if (!queryRes.ok) {
      return res.status(queryRes.status).json({ error: queryData.message });
    }

    const isVideoFile = (name = "", url = "") =>
      /\.(mp4|mov|webm|m4v)(\?|$)/i.test(name) ||
      /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url);

    const posts = queryData.results
      .map((page) => {
        const props = page.properties;
        const rawFiles = props.Media?.files || [];

        const mediaItems = rawFiles
          .map((file) => {
            const url =
              file.type === "file"
                ? file.file.url
                : file.type === "external"
                ? file.external.url
                : null;
            if (!url) return null;
            return {
              url,
              type: isVideoFile(file.name, url) ? "video" : "image",
            };
          })
          .filter(Boolean);

        if (!mediaItems.length) return null;

        const isReel =
          mediaItems.some((m) => m.type === "video") && mediaItems.length <= 2;
        const isCarousel = !isReel && mediaItems.length > 1;

        const captionText = (props.Caption?.rich_text || [])
          .map((t) => t.plain_text)
          .join("");

        return {
          id: page.id,
          title: props.Name?.title?.[0]?.plain_text || "Untitled",
          caption: captionText,
          status: props.Status?.status?.name || props.Status?.select?.name || "",
          date: props["Publish Date"]?.date?.start || "",
          cover: mediaItems[0],
          mediaItems,
          isReel,
          isCarousel,
        };
      })
      .filter(Boolean);

    res.setHeader("Cache-Control", "no-store, max-age=0");
    return res.status(200).json({ posts });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
