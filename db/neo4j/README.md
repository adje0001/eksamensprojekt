# Neo4j alternative design

Design only. Nothing here runs in Docker or against the API, and the queries have not been
executed against a real Neo4j instance. The design uses the same data as PostgreSQL
(`db/seed/seed.sql`) and MongoDB (`db/mongo/`), so the three can be compared.

## Model

| PostgreSQL | Neo4j |
| --- | --- |
| `users` | `(:User)` node |
| `conversations` | `(:Conversation)` node |
| `conversation_participants` | `(:User)-[:MEMBER_OF {joinedAt}]->(:Conversation)` |
| `messages` | `(:Message)` node |
| `messages.conversation_id` | `(:Message)-[:IN]->(:Conversation)` |
| `messages.sender_id` | `(:User)-[:SENT]->(:Message)` |
| `conversations.created_by` | `(:User)-[:CREATED]->(:Conversation)` |

Properties:

- `User`: `id`, `email`, `firstName`, `lastName`, `passwordHash`, `role`, `createdAt`
- `Conversation`: `id`, `title` (missing for 1:1 chats), `isGroup`, `createdAt`
- `Message`: `id`, `body`, `createdAt`

`id` keeps the PostgreSQL id, so data can be compared across the three databases.

A foreign key becomes a relationship. `ON DELETE` has no equivalent:

- Deleting a user with `DETACH DELETE` removes its `MEMBER_OF`, `SENT` and `CREATED`
  relationships. Its messages stay without a `SENT` relationship, the same result as
  `SET NULL` in PostgreSQL.
- Deleting a conversation does not delete its messages. The application must delete
  them first, like in MongoDB.

## Constraints

```cypher
CREATE CONSTRAINT user_id IF NOT EXISTS FOR (u:User) REQUIRE u.id IS UNIQUE;
CREATE CONSTRAINT user_email IF NOT EXISTS FOR (u:User) REQUIRE u.email IS UNIQUE;
CREATE CONSTRAINT conversation_id IF NOT EXISTS FOR (c:Conversation) REQUIRE c.id IS UNIQUE;
CREATE CONSTRAINT message_id IF NOT EXISTS FOR (m:Message) REQUIRE m.id IS UNIQUE;
```

A relationship always connects two existing nodes. Neo4j cannot require that a
`Message` has an `IN` relationship, and property existence constraints
(`IS NOT NULL`) need Neo4j Enterprise.

## Queries

The same three questions as in PostgreSQL (`db/queries.sql`) and MongoDB.

### 1. Newest 50 messages in a conversation

```cypher
MATCH (m:Message)-[:IN]->(:Conversation {id: $conversationId})
WITH m ORDER BY m.createdAt DESC LIMIT 50
OPTIONAL MATCH (sender:User)-[:SENT]->(m)
RETURN m.id AS id,
       coalesce(sender.firstName + ' ' + sender.lastName, 'Slettet bruger') AS sender,
       m.body AS body,
       m.createdAt AS createdAt
ORDER BY createdAt DESC;
```

Neo4j follows every `IN` relationship of the conversation and then sorts. There is no
equivalent of the PostgreSQL index on `(conversation_id, created_at DESC)`, so this gets
slower as a conversation grows. Here PostgreSQL and MongoDB have the advantage.

### 2. My conversations, newest activity first

```cypher
MATCH (:User {id: $userId})-[:MEMBER_OF]->(c:Conversation)
OPTIONAL MATCH (m:Message)-[:IN]->(c)
RETURN c.id AS id,
       coalesce(c.title, '1:1-chat') AS title,
       c.isGroup AS isGroup,
       max(m.createdAt) AS lastMessageAt
ORDER BY lastMessageAt IS NULL, lastMessageAt DESC;
```

`lastMessageAt IS NULL` puts conversations without messages last. Cypher sorts `null`
first in descending order.

### 3. Suggest new contacts

People who share a conversation with my contacts, but not with me. Not a feature of the
app: it is the kind of question a graph database is built for.

```cypher
MATCH (me:User {id: $userId})-[:MEMBER_OF]->(:Conversation)<-[:MEMBER_OF]-(contact:User)
WITH DISTINCT me, contact
MATCH (contact)-[:MEMBER_OF]->(c:Conversation)<-[:MEMBER_OF]-(forslag:User)
WHERE forslag <> me
  AND NOT EXISTS { (me)-[:MEMBER_OF]->(:Conversation)<-[:MEMBER_OF]-(forslag) }
RETURN forslag.id AS userId, count(DISTINCT c) AS forbindelser
ORDER BY forbindelser DESC
LIMIT 10;
```

In SQL the same question needs the participants table four times (see the synopsis,
kodeeksempel 3).
