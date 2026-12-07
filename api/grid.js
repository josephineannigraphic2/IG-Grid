export default async function handler(req, res) {
  const NOTION_KEY = process.env.NOTION_API_KEY;
  const DATABASE_ID = process.env.NOTION_DATABASE_ID;
  const NOTION_VERSION = "2026-12-01";

  const headers = {
    Authorization: `Bearer ${NOTION_KEY}`,
    "Notion-Version": NOTION_VERSION,
    "Content-Type": "application/json",
  };

  try {
    const dbRes = await fetch(`https://api.notion.com/v1/databases/${DATABASE_ID}`, {
      headers,
    });
    const dbData = await dbRes.json();

    if (!dbRes.ok) {
      return res.status(dbRes.status).json({ error: dbData.message });
    }

    const dataSourceId = dbData.data_sources?.[0]?.id || DATABASE_ID;
    const queryEndpoint = dbData.data_sources?.[0]?.id
      ? `https://api.notion.com/v1/data_sources/${dataSourceId}/query`
      : `https://api.notion.com/v1/databases/${DATABASE_ID}/query`;

    const queryRes = await fetch(queryEndpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        sorts: [{ property: "Publish Date", direction: "descending" }],
        page_size: 30,
      }),
    });

    const queryData = await queryRes.json();
    if (!queryRes.ok) {
      return res.status(queryRes.status).json({ error: queryData.message });
    }

    const posts = queryData.results
      .map((page) => {
        const props = page.properties;
        const files = props.Media?.files || [];
        const firstFile = files[0];

        const imageUrl =
          firstFile?.type === "file"
            ? firstFile.file.url
            : firstFile?.type === "external"
            ? firstFile.external.url
            : null;

        return {
          id: page.id,
          title: props.Name?.title?.[0]?.plain_text || "Untitled",
          status: props.Status?.status?.name || props.Status?.select?.name || "",
          date: props["Publish Date"]?.date?.start || "",
          imageUrl,
          isCarousel: files.length > 1,
        };
      })
      .filter((post) => post.imageUrl !== null);

    res.setHeader("Cache-Control", "no-store, max-age=0");
    return res.status(200).json({ posts });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
}
