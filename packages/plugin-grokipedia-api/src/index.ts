import { defineDkgPlugin } from "../../plugins/dist";
import { openAPIRoute, z } from "../../plugin-swagger/dist";
import { GrokipediaClient } from "grokipedia-api";

export default defineDkgPlugin((ctx, mcp, api) => {
  const client = new GrokipediaClient();

  // Shared utility functions
  async function searchGrokipedia(
    query: string,
    limit: number = 12,
    offset: number = 0
  ) {
    try {
      const results = await client.search(query, limit, offset);
      return results;
    } catch (error) {
      throw new Error(`Grokipedia search failed: ${error}`);
    }
  }

  async function getGrokipediaPage(slug: string, includeContent: boolean = true) {
    try {
      const page = await client.getPage(slug, includeContent);
      return page;
    } catch (error) {
      throw new Error(`Failed to retrieve Grokipedia page: ${error}`);
    }
  }

  // MCP Tool: Search Grokipedia
  mcp.registerTool(
    "search_grokipedia",
    {
      title: "Search Grokipedia",
      description: "Search for articles on Grokipedia",
      inputSchema: {
        query: z.string().describe("Search query"),
        limit: z.number().optional().describe("Number of results (default: 12)"),
        offset: z.number().optional().describe("Pagination offset (default: 0)"),
      },
    },
    async ({ query, limit = 12, offset = 0 }) => {
      const results = await searchGrokipedia(query, limit, offset);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(results, null, 2),
          },
        ],
      };
    }
  );

  // MCP Tool: Get Grokipedia Page
  mcp.registerTool(
    "get_grokipedia_page",
    {
      title: "Get Grokipedia Page",
      description: "Retrieve a full Grokipedia page by slug",
      inputSchema: {
        slug: z.string().describe("Page slug (e.g., 'United_Petroleum')"),
        includeContent: z.boolean().optional().describe("Include full content (default: true)"),
      },
    },
    async ({ slug, includeContent = true }) => {
      const page = await getGrokipediaPage(slug, includeContent);
      return {
        content: [
          {
            type: "text",
            text: JSON.stringify(page, null, 2),
          },
        ],
      };
    }
  );

  // API Route: Search Grokipedia
  api.get(
    "/search",
    openAPIRoute(
      {
        tag: "Grokipedia",
        summary: "Search Grokipedia articles",
        description: "Search for articles on Grokipedia with pagination support",
        query: z.object({
          query: z.string().openapi({
            description: "Search query",
            example: "machine learning",
          }),
          limit: z.number({ coerce: true }).optional().openapi({
            description: "Number of results",
            example: 12,
          }),
          offset: z.number({ coerce: true }).optional().openapi({
            description: "Pagination offset",
            example: 0,
          }),
        }),
        response: {
          description: "Search results from Grokipedia",
          schema: z.object({
            results: z.array(
              z.object({
                title: z.string(),
                slug: z.string(),
                viewCount: z.number(),
              })
            ),
          }),
        },
      },
      async (req, res) => {
        const { query, limit = 12, offset = 0 } = req.query;
        const results = await searchGrokipedia(
          query as string,
          Number(limit),
          Number(offset)
        );
        // Ensure results match the expected response shape and types
        res.json({
          results: results.results.map(r => ({
            title: r.title,
            slug: r.slug,
            viewCount: typeof r.viewCount === 'string' ? Number(r.viewCount) : (r.viewCount ?? 0),
          })),
        });
      }
    )
  );

  // API Route: Get Grokipedia Page
  api.get(
    "/page/:slug",
    openAPIRoute(
      {
        tag: "Grokipedia",
        summary: "Get Grokipedia page",
        description: "Retrieve a full Grokipedia page including content and citations",
        params: z.object({
          slug: z.string().openapi({ description: "...", example: "..." }),
        }),
        query: z.object({
          includeContent: z
            .enum(["true", "false"])
            .optional()
            .openapi({
              description: "Include full page content",
              example: "true",
            }),
        }),
        response: {
          description: "Grokipedia page data",
          schema: z.object({
            page: z.object({
              title: z.string(),
              content: z.string(),
              citations: z.array(
                z.object({
                  id: z.string(),
                  title: z.string(),
                  url: z.string(),
                })
              ),
            }),
          }),
        },
      },
      async (req, res) => {
        const { slug } = req.params;
        const { includeContent } = req.query;
        const pageResult = await getGrokipediaPage(
          slug,
          includeContent !== "false"
        );
        if (!pageResult || !pageResult.page.title) {
          res.json({ error: "Page not found" });
          return;
        }
      
        const cleanPage = {
          title: pageResult.page.title,
          content: pageResult.page.content,
          citations: Array.isArray(pageResult.page.citations) ? pageResult.page.citations : [],
        };
      
        res.json({ page: cleanPage });
      }
    )
  );
});