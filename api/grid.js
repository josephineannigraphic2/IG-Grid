export default async function handler(req, res) {
  const NOTION_KEY = process.env.NOTION_API_KEY;
  const DATABASE_ID = process.env.NOTION_DATABASE_ID;

  try {
    const queryRes = await fetch(
      `https://api.notion.com/v1/databases/${DATABASE_ID}/query`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${NOTION_KEY}`,
          "Notion-Version": "2022-06-28",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          sorts: [{ property: "Publish Date", direction: "descending" }],
          page_size: 30,
        }),
      }
    );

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
