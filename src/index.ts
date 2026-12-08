#!/usr/bin/env node

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  Tool,
} from "@modelcontextprotocol/sdk/types.js";
import {
  listProfiles,
  checkLogin,
  findProfile,
  searchContent,
  executeRaw,
} from "./ego-client.js";

const server = new Server(
  {
    name: "ego-browser-mcp",
    version: "1.0.0",
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

const TOOLS: Tool[] = [
  {
    name: "ego_list_profiles",
    description: "Lists all local browser profiles configured in Ego Lite (e.g. 'tanveer', 'Millionstack', 'Azhar', 'Raju', 'Default').",
    inputSchema: {
      type: "object",
      properties: {},
      required: [],
    },
  },
  {
    name: "ego_check_account",
    description: "Quickly checks if a specific Ego Lite profile is logged into a platform (LinkedIn, Facebook, Instagram, Twitter/X, Google, YouTube) and returns the current state.",
    inputSchema: {
      type: "object",
      properties: {
        profile: {
          type: "string",
          description: "Profile ID or name (e.g. 'tanveer', 'Default', 'Millionstack', 'Profile 18').",
        },
        platform: {
          type: "string",
          enum: ["linkedin", "facebook", "instagram", "twitter", "google", "youtube", "custom"],
          description: "Target platform to check.",
        },
        customUrl: {
          type: "string",
          description: "Required only if platform is 'custom'.",
        },
      },
      required: ["profile", "platform"],
    },
  },
  {
    name: "ego_find_profile",
    description: "Opens a user/account profile (LinkedIn or other URLs) in the chosen Ego profile and extracts headline, bio, location, and key details.",
    inputSchema: {
      type: "object",
      properties: {
        profile: {
          type: "string",
          description: "Profile ID or name (e.g. 'tanveer', 'Default', 'Profile 18').",
        },
        targetUrlOrHandle: {
          type: "string",
          description: "Profile URL (e.g. 'https://www.linkedin.com/in/username' or just 'in/username').",
        },
      },
      required: ["profile", "targetUrlOrHandle"],
    },
  },
  {
    name: "ego_search_content",
    description: "Performs a fast content/post search on LinkedIn or Google using the authenticated Ego session.",
    inputSchema: {
      type: "object",
      properties: {
        profile: {
          type: "string",
          description: "Profile ID or name (e.g. 'tanveer', 'Default').",
        },
        query: {
          type: "string",
          description: "Search keyword or topic query (e.g. 'Claude Code', 'AI SDR').",
        },
        platform: {
          type: "string",
          enum: ["linkedin", "google"],
          default: "linkedin",
          description: "Search platform.",
        },
      },
      required: ["profile", "query"],
    },
  },
  {
    name: "ego_run_script",
    description: "Executes an advanced custom automation snippet in the chosen Ego Lite profile. Gives access to `page` and `task`.",
    inputSchema: {
      type: "object",
      properties: {
        profile: {
          type: "string",
          description: "Profile ID or name.",
        },
        scriptBody: {
          type: "string",
          description: "JavaScript code to execute. Can use `await page.goto(url)`, `await page.snapshot()`, `await page.evaluate(...)`, `console.log(JSON.stringify(...))`. Output JSON string to stdout.",
        },
      },
      required: ["profile", "scriptBody"],
    },
  },
];

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return { tools: TOOLS };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case "ego_list_profiles": {
        const profiles = await listProfiles();
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(profiles, null, 2),
            },
          ],
        };
      }

      case "ego_check_account": {
        const profile = String(args?.profile || "Default");
        const platform = (args?.platform as any) || "linkedin";
        const customUrl = args?.customUrl ? String(args.customUrl) : undefined;
        const result = await checkLogin(profile, platform, customUrl);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case "ego_find_profile": {
        const profile = String(args?.profile || "Default");
        const target = String(args?.targetUrlOrHandle || "");
        const result = await findProfile(profile, target);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case "ego_search_content": {
        const profile = String(args?.profile || "Default");
        const query = String(args?.query || "");
        const platform = (args?.platform as any) || "linkedin";
        const result = await searchContent(profile, query, platform);
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      case "ego_run_script": {
        const profile = String(args?.profile || "Default");
        const scriptBody = String(args?.scriptBody || "");
        const result = await executeRaw(profile, scriptBody);
        return {
          content: [
            {
              type: "text",
              text: typeof result === "string" ? result : JSON.stringify(result, null, 2),
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (err: any) {
    return {
      isError: true,
      content: [
        {
          type: "text",
          text: `Error executing ${name}: ${err?.message || String(err)}`,
        },
      ],
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  process.stderr.write("Ego Lite Browser MCP Server running on stdio\n");
}

main().catch((error) => {
  process.stderr.write(`Fatal server error: ${error}\n`);
  process.exit(1);
});
