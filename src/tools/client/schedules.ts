import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { PanelRegistry } from "../../config/panels.js";
import { pteroRequest } from "../../pterodactyl/client.js";
import { fail, inlineFrom, ok, panelArg } from "../common.js";

const cron = {
  minute: z.string().describe('Cron minute, e.g. "0" or "*/5".'),
  hour: z.string(),
  day_of_month: z.string(),
  month: z.string(),
  day_of_week: z.string(),
};

export function registerClientScheduleTools(server: McpServer, registry: PanelRegistry): void {
  const base = (s: string) => `/servers/${s}/schedules`;

  server.registerTool(
    "schedule_list",
    {
      title: "List schedules",
      description: "List the server's scheduled tasks.",
      inputSchema: { ...panelArg, server: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(await pteroRequest(panel, "client", "GET", base(args.server)));
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "schedule_get",
    {
      title: "Get a schedule",
      description: "Get one schedule and its tasks.",
      inputSchema: { ...panelArg, server: z.string(), schedule: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        return ok(
          await pteroRequest(panel, "client", "GET", `${base(args.server)}/${args.schedule}`),
        );
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "schedule_create",
    {
      title: "Create a schedule",
      description: "Create a schedule with a cron expression.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        name: z.string(),
        ...cron,
        is_active: z.boolean().optional(),
        only_when_online: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(panel, "client", "POST", base(args.server), {
          body: {
            name: args.name,
            minute: args.minute,
            hour: args.hour,
            day_of_month: args.day_of_month,
            month: args.month,
            day_of_week: args.day_of_week,
            is_active: args.is_active ?? true,
            only_when_online: args.only_when_online ?? false,
          },
        });
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "schedule_update",
    {
      title: "Update a schedule",
      description:
        "Update a schedule. Pterodactyl requires the full cron expression and name on update.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        schedule: z.string(),
        name: z.string(),
        ...cron,
        is_active: z.boolean().optional(),
        only_when_online: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(
          panel,
          "client",
          "POST",
          `${base(args.server)}/${args.schedule}`,
          {
            body: {
              name: args.name,
              minute: args.minute,
              hour: args.hour,
              day_of_month: args.day_of_month,
              month: args.month,
              day_of_week: args.day_of_week,
              is_active: args.is_active ?? true,
              only_when_online: args.only_when_online ?? false,
            },
          },
        );
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "schedule_delete",
    {
      title: "Delete a schedule",
      description: "Delete a schedule and its tasks.",
      inputSchema: { ...panelArg, server: z.string(), schedule: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(panel, "client", "DELETE", `${base(args.server)}/${args.schedule}`);
        return ok({ schedule: args.schedule, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "schedule_execute",
    {
      title: "Run a schedule now",
      description: "Trigger a schedule to run immediately.",
      inputSchema: { ...panelArg, server: z.string(), schedule: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(
          panel,
          "client",
          "POST",
          `${base(args.server)}/${args.schedule}/execute`,
        );
        return ok({ schedule: args.schedule, executed: true });
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "schedule_task_create",
    {
      title: "Add a task to a schedule",
      description:
        "Add a task. action is command, power, or backup; payload is the command, power signal, or ignored globs.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        schedule: z.string(),
        action: z.enum(["command", "power", "backup"]),
        payload: z.string().optional(),
        time_offset: z.number().int().min(0).describe("Seconds after the previous task."),
        sequence_id: z.number().int().min(1).optional().describe("Position in the schedule."),
        continue_on_failure: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(
          panel,
          "client",
          "POST",
          `${base(args.server)}/${args.schedule}/tasks`,
          {
            body: {
              action: args.action,
              payload: args.payload,
              time_offset: args.time_offset,
              sequence_id: args.sequence_id,
              continue_on_failure: args.continue_on_failure ?? false,
            },
          },
        );
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "schedule_task_update",
    {
      title: "Update a schedule task",
      description: "Update a task within a schedule.",
      inputSchema: {
        ...panelArg,
        server: z.string(),
        schedule: z.string(),
        task: z.string(),
        action: z.enum(["command", "power", "backup"]),
        payload: z.string().optional(),
        time_offset: z.number().int().min(0),
        sequence_id: z.number().int().min(1).optional(),
        continue_on_failure: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        const res = await pteroRequest(
          panel,
          "client",
          "POST",
          `${base(args.server)}/${args.schedule}/tasks/${args.task}`,
          {
            body: {
              action: args.action,
              payload: args.payload,
              time_offset: args.time_offset,
              sequence_id: args.sequence_id,
              continue_on_failure: args.continue_on_failure ?? false,
            },
          },
        );
        return ok(res);
      } catch (e) {
        return fail(e);
      }
    },
  );

  server.registerTool(
    "schedule_task_delete",
    {
      title: "Delete a schedule task",
      description: "Remove a task from a schedule.",
      inputSchema: { ...panelArg, server: z.string(), schedule: z.string(), task: z.string() },
    },
    async (args) => {
      try {
        const panel = await registry.resolve({ panel: args.panel, inline: inlineFrom(args) });
        await pteroRequest(
          panel,
          "client",
          "DELETE",
          `${base(args.server)}/${args.schedule}/tasks/${args.task}`,
        );
        return ok({ task: args.task, deleted: true });
      } catch (e) {
        return fail(e);
      }
    },
  );
}
