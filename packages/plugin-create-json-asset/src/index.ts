import { defineDkgPlugin } from "@dkg/plugins";
import { openAPIRoute, z } from "@dkg/plugin-swagger";

// Schema definitions for the comparison asset
const DivergenceSchema = z.object({
  section: z.string(),
  wikipediaText: z.string(),
  grokipediaText: z.string(),
  divergenceType: z.string(),
});

const HallucinationSchema = z.object({
  claim: z.string(),
  reason: z.string(),
  severity: z.string(),
});

const BiasSchema = z.object({
  statement: z.string(),
  reason: z.string(),
  biasType: z.string(),
});

const CommunityNoteSchema = z.object({
  text: z.string(),
  authorDid: z.string(),
  createdAt: z.string(),
});

const ComparisonAssetInputSchema = z.object({
  topicSlug: z.string(),
  topicName: z.string(),
  wikipediaUrl: z.string(),
  grokipediaUrl: z.string(),
  similarityScore: z.number().min(0).max(100),
  divergences: z.array(DivergenceSchema).optional().default([]),
  hallucinations: z.array(HallucinationSchema).optional().default([]),
  biases: z.array(BiasSchema).optional().default([]),
  communityNotes: z.array(CommunityNoteSchema).optional().default([]),
  agentName: z.string(),
  agentDid: z.string(),
  tokenVotes: z.number().optional().default(0),
  confidence: z.number().min(0).max(1).optional().default(0),
});

type ComparisonAssetInput = z.infer<typeof ComparisonAssetInputSchema>;

export default defineDkgPlugin((ctx, mcp, api) => {
  // Helper function to create the JSON-LD comparison asset
  function createComparisonAsset(input: ComparisonAssetInput): object {
    const timestamp = new Date().toISOString();

    return {
      "@context": {
        schema: "http://schema.org/",
        prov: "http://www.w3.org/ns/prov#",
        grok: "https://grokipedia.org/schema#",
      },
      "@id": `urn:topic-comparison:${input.topicSlug}:${timestamp}`,
      "@type": "grok:ContentComparison",
      "schema:name": `Wikipedia vs Grokipedia – ${input.topicName} Comparison`,
      "schema:about": {
        "@id": input.wikipediaUrl,
      },
      "grok:sourceA": {
        "@id": input.wikipediaUrl,
        "@type": "schema:WebPage",
      },
      "grok:sourceB": {
        "@id": input.grokipediaUrl,
        "@type": "schema:WebPage",
      },
      "grok:similarityScore": input.similarityScore,
      "grok:divergences": input.divergences.map((d) => ({
        "@type": "grok:Divergence",
        "grok:section": d.section,
        "grok:wikipediaText": d.wikipediaText,
        "grok:grokipediaText": d.grokipediaText,
        "grok:divergenceType": d.divergenceType,
      })),
      "grok:detectedHallucinations": input.hallucinations.map((h) => ({
        "@type": "grok:Hallucination",
        "grok:grokipediaClaim": h.claim,
        "grok:reason": h.reason,
        "grok:severity": h.severity,
      })),
      "grok:biasIndicators": input.biases.map((b) => ({
        "@type": "grok:Bias",
        "grok:statement": b.statement,
        "grok:reason": b.reason,
        "grok:biasType": b.biasType,
      })),
      "grok:communityNotes": input.communityNotes.map((n) => ({
        "@type": "grok:CommunityNote",
        "schema:text": n.text,
        "schema:author": n.authorDid,
        "schema:dateCreated": n.createdAt,
      })),
      "prov:wasGeneratedBy": {
        "@type": "grok:ComparisonAgent",
        "schema:name": input.agentName,
        "schema:creator": input.agentDid,
        "schema:dateCreated": timestamp,
      },
      "grok:trustModel": {
        "grok:tokenWeightedVotes": input.tokenVotes,
        "grok:confidence": input.confidence,
      },
    };
  }

  // MCP Tool for agents to create and publish comparison assets
  mcp.registerTool(
    "create-comparison-asset",
    {
      title: "Create Comparison Asset",
      description:
        "Create and publish a Wikipedia vs Grokipedia comparison asset to the DKG",
      inputSchema: {
        topicSlug: z.string(),
        topicName: z.string(),
        wikipediaUrl: z.string(),
        grokipediaUrl: z.string(),
        similarityScore: z.number().min(0).max(100),
        divergences: z.array(DivergenceSchema).optional(),
        hallucinations: z.array(HallucinationSchema).optional(),
        biases: z.array(BiasSchema).optional(),
        communityNotes: z.array(CommunityNoteSchema).optional(),
        agentName: z.string(),
        agentDid: z.string(),
        tokenVotes: z.number().optional(),
        confidence: z.number().min(0).max(1).optional(),
      },
    },
    async (input: any) => {
      try {
        // Parse and validate input
        const validatedInput = ComparisonAssetInputSchema.parse(input);
        
        // Create the JSON-LD asset
        const assetContent = createComparisonAsset(validatedInput);

        // Publish to DKG using the dkg context
        const result = await ctx.dkg.asset.create(
          {
            public: assetContent,
          },
          {
            epochsNum: 2,
          },
        );

        // Return success with UAL
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  success: true,
                  message: "Comparison asset created and published successfully",
                  ual: result.UAL,
                  assetId: `urn:topic-comparison:${validatedInput.topicSlug}:${new Date().toISOString()}`,
                  topicName: validatedInput.topicName,
                  similarityScore: validatedInput.similarityScore,
                  divergenceCount: validatedInput.divergences.length,
                  hallucinationCount: validatedInput.hallucinations.length,
                  biasCount: validatedInput.biases.length,
                },
                null,
                2,
              ),
            },
          ],
        };
      } catch (error: any) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(
                {
                  success: false,
                  error: error.message || "Failed to create comparison asset",
                },
                null,
                2,
              ),
            },
          ],
        };
      }
    },
  );

  // REST API endpoint for creating comparison assets
  api.post(
    "/comparison-asset",
    openAPIRoute(
      {
        tag: "Comparison Assets",
        summary: "Create and publish comparison asset",
        description:
          "Create a Wikipedia vs Grokipedia comparison asset and publish it to the DKG",
        body: ComparisonAssetInputSchema,
        response: {
          description: "Comparison asset creation result",
          schema: z.object({
            success: z.boolean(),
            message: z.string().optional(),
            ual: z.string().optional(),
            assetId: z.string().optional(),
            topicName: z.string().optional(),
            similarityScore: z.number().optional(),
            divergenceCount: z.number().optional(),
            hallucinationCount: z.number().optional(),
            biasCount: z.number().optional(),
            error: z.string().optional(),
          }),
        },
      },
      async (req, res) => {
        try {
          const input = req.body as ComparisonAssetInput;

          // Create the JSON-LD asset
          const assetContent = createComparisonAsset(input);

          // Publish to DKG
          const result = await ctx.dkg.asset.create(
            {
              public: assetContent,
            },
            {
              epochsNum: 2,
            },
          );

          // Return success response
          res.json({
            success: true,
            message: "Comparison asset created and published successfully",
            ual: result.UAL,
            assetId: `urn:topic-comparison:${input.topicSlug}:${new Date().toISOString()}`,
            topicName: input.topicName,
            similarityScore: input.similarityScore,
            divergenceCount: input.divergences.length,
            hallucinationCount: input.hallucinations.length,
            biasCount: input.biases.length,
          });
        } catch (error: any) {
          console.error("❌ Failed to create comparison asset:", error);
          res.status(500).json({
            success: false,
            error: error.message || "Failed to create comparison asset",
          });
        }
      },
    ),
  );

  // Optional: GET endpoint to retrieve comparison asset by UAL
  api.get(
    "/comparison-asset/:ual",
    openAPIRoute(
      {
        tag: "Comparison Assets",
        summary: "Get comparison asset",
        description: "Retrieve a comparison asset from the DKG by UAL",
        params: z.object({
          ual: z.string(),
        }),
        response: {
          description: "Comparison asset data",
          schema: z.object({
            success: z.boolean(),
            data: z.any().optional(),
            error: z.string().optional(),
          }),
        },
      },
      async (req, res) => {
        try {
          const { ual } = req.params;

          // Retrieve from DKG
          const result = await ctx.dkg.asset.get(ual);

          res.json({
            success: true,
            data: result,
          });
        } catch (error: any) {
          console.error("❌ Failed to retrieve comparison asset:", error);
          res.status(500).json({
            success: false,
            error: error.message || "Failed to retrieve comparison asset",
          });
        }
      },
    ),
  );
});
