import { defineDkgPlugin } from "@dkg/plugins";
import { openAPIRoute, z } from "@dkg/plugin-swagger";
import wiki from "wikipedia";
import axios from "axios";

export default defineDkgPlugin((ctx, mcp, api) => {
  // Configure axios globally to add User-Agent header for Wikipedia API requests
  // Wikipedia requires a User-Agent that identifies your application
  axios.defaults.headers.common['User-Agent'] = "DKG-Wikipedia-Plugin/1.0 (https://github.com/0xmkar/cross-chain-intent-explorer; omkarjadhav2103@gmail.com) Node.js";
  axios.defaults.headers.common['Api-User-Agent'] = "DKG-Wikipedia-Plugin/1.0 (https://github.com/0xmkar/cross-chain-intent-explorer; omkarjadhav2103@gmail.com) Node.js";

  // Set Wikipedia language to English
  wiki.setLang("en");

  // Wikipedia scraper function - search for a topic and get summary
  async function searchWikipedia(query: string, limit: number = 5) {
    try {
      const searchResults = await wiki.search(query, { limit });
      return searchResults.results;
    } catch (error) {
      throw new Error(`Wikipedia search failed: ${error}`);
    }
  }

  // Wikipedia scraper function - get page content
  async function getWikipediaPage(title: string) {
    try {
      const page = await wiki.page(title);
      const [summary, content, images, references, categories] = await Promise.all([
        page.summary(),
        page.content(),
        page.images(),
        page.references(),
        page.categories(),
      ]);
      
      return {
        title: page.pageid ? title : page.title,
        url: page.fullurl,
        summary: summary.extract,
        content,
        images: images.slice(0, 10), // Limit to first 10 images
        references: references.slice(0, 20), // Limit to first 20 references
        categories: categories.slice(0, 15), // Limit to first 15 categories
      };
    } catch (error) {
      throw new Error(`Failed to fetch Wikipedia page: ${error}`);
    }
  }

  // MCP Tool: Search Wikipedia
  mcp.registerTool(
    "wikipedia_search",
    {
      title: "Wikipedia Search Tool",
      description: "Search Wikipedia for topics and get a list of relevant articles",
      inputSchema: { 
        query: z.string().describe("The search query"),
        limit: z.number().optional().describe("Number of results to return (default: 5)"),
      },
    },
    async ({ query, limit }) => {
      try {
        const results = await searchWikipedia(query, limit);
        return {
          content: [{ 
            type: "text", 
            text: JSON.stringify(results, null, 2) 
          }],
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${error}` }],
          isError: true,
        };
      }
    },
  );

  // MCP Tool: Get Wikipedia Page
  mcp.registerTool(
    "wikipedia_page",
    {
      title: "Wikipedia Page Fetcher",
      description: "Get full content of a Wikipedia page including summary, content, images, references, and categories",
      inputSchema: { 
        title: z.string().describe("The title of the Wikipedia page"),
      },
    },
    async ({ title }) => {
      try {
        const pageData = await getWikipediaPage(title);
        return {
          content: [{ 
            type: "text", 
            text: JSON.stringify(pageData, null, 2) 
          }],
        };
      } catch (error) {
        return {
          content: [{ type: "text", text: `Error: ${error}` }],
          isError: true,
        };
      }
    },
  );

  // API Route: Search Wikipedia
  api.get(
    "/wikipedia/search",
    openAPIRoute(
      {
        tag: "Wikipedia",
        summary: "Search Wikipedia",
        description: "Search Wikipedia for topics and get a list of relevant articles",
        query: z.object({
          query: z.string().openapi({
            description: "The search query",
            example: "Albert Einstein",
          }),
          limit: z.number({ coerce: true }).optional().openapi({
            description: "Number of results to return",
            example: 5,
          }),
        }),
        response: {
          description: "Search results from Wikipedia",
          schema: z.object({
            results: z.array(z.any()),
          }),
        },
      },
      async (req, res) => {
        try {
          const { query, limit } = req.query;
          const results = await searchWikipedia(query, limit);
          res.json({ results });
        } catch (error) {
          res.status(500).json({ error: String(error) });
        }
      },
    ),
  );

  // API Route: Get Wikipedia Page
  api.get(
    "/wikipedia/page",
    openAPIRoute(
      {
        tag: "Wikipedia",
        summary: "Get Wikipedia Page",
        description: "Get full content of a Wikipedia page including summary, content, images, references, and categories",
        query: z.object({
          title: z.string().openapi({
            description: "The title of the Wikipedia page",
            example: "Albert Einstein",
          }),
        }),
        response: {
          description: "Wikipedia page data",
          schema: z.object({
            title: z.string(),
            url: z.string(),
            summary: z.string(),
            content: z.string(),
            images: z.array(z.string()),
            references: z.array(z.string()),
            categories: z.array(z.string()),
          }),
        },
      },
      async (req, res) => {
        try {
          const { title } = req.query;
          const pageData = await getWikipediaPage(title);
          res.json(pageData);
        } catch (error) {
          res.status(500).json({ error: String(error) });
        }
      },
    ),
  );
});
