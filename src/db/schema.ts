import {
  pgTable,
  uuid,
  text,
  timestamp,
  bigint,
  integer,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull(),
    displayName: text("display_name"),
    ingestionTokenHash: text("ingestion_token_hash"),
    ingestionTokenCreatedAt: timestamp("ingestion_token_created_at", {
      withTimezone: true,
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("users_email_unique").on(t.email),
    uniqueIndex("users_token_hash_unique").on(t.ingestionTokenHash),
  ],
);

export const ingestedMessages = pgTable(
  "ingested_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    messageUuid: text("message_uuid").notNull(),
    sessionId: text("session_id"),
    timestamp: timestamp("timestamp", { withTimezone: true }).notNull(),
    model: text("model").notNull().default(""),
    serviceTier: text("service_tier").notNull().default(""),
    inputTokens: bigint("input_tokens", { mode: "number" })
      .notNull()
      .default(0),
    cacheCreationInputTokens: bigint("cache_creation_input_tokens", {
      mode: "number",
    })
      .notNull()
      .default(0),
    cacheReadInputTokens: bigint("cache_read_input_tokens", { mode: "number" })
      .notNull()
      .default(0),
    outputTokens: bigint("output_tokens", { mode: "number" })
      .notNull()
      .default(0),
    ingestedAt: timestamp("ingested_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    uniqueIndex("ingested_messages_user_uuid_unique").on(
      t.userId,
      t.messageUuid,
    ),
    index("ingested_messages_user_ts_idx").on(t.userId, t.timestamp),
  ],
);

export const magicLinkRedemptions = pgTable("magic_link_redemptions", {
  jti: text("jti").primaryKey(),
  email: text("email").notNull(),
  redeemedAt: timestamp("redeemed_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const ingestRuns = pgTable("ingest_runs", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  endedAt: timestamp("ended_at", { withTimezone: true }),
  status: text("status").notNull(),
  messagesReceived: integer("messages_received").notNull().default(0),
  messagesInserted: integer("messages_inserted").notNull().default(0),
  error: text("error"),
});

export type User = typeof users.$inferSelect;
export type IngestedMessage = typeof ingestedMessages.$inferSelect;
export type IngestRun = typeof ingestRuns.$inferSelect;
export type MagicLinkRedemption = typeof magicLinkRedemptions.$inferSelect;
