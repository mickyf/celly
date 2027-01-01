-- Conversations with Celly. One turn is a question with its answer; only answered ones are saved.
CREATE TABLE chat_conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  -- The first question, shortened
  title TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- When the last answer came in
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (id, user_id)
);

CREATE TABLE chat_turns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  -- [{ url, title }]
  sources JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- Together with the user, so that nobody can write into someone else's conversation
  FOREIGN KEY (conversation_id, user_id) REFERENCES chat_conversations (id, user_id) ON DELETE CASCADE
);

CREATE INDEX chat_conversations_user_id_updated_at_idx ON chat_conversations (user_id, updated_at DESC);
CREATE INDEX chat_turns_conversation_id_created_at_idx ON chat_turns (conversation_id, created_at);
CREATE INDEX chat_turns_user_id_idx ON chat_turns (user_id);

ALTER TABLE chat_conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE chat_turns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own chat conversations"
  ON chat_conversations FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can insert their own chat conversations"
  ON chat_conversations FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can update their own chat conversations"
  ON chat_conversations FOR UPDATE
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can delete their own chat conversations"
  ON chat_conversations FOR DELETE
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can view their own chat turns"
  ON chat_turns FOR SELECT
  USING ((SELECT auth.uid()) = user_id);

CREATE POLICY "Users can insert their own chat turns"
  ON chat_turns FOR INSERT
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- Turns are never changed, and only deleted together with their conversation.

CREATE FUNCTION touch_chat_conversation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  UPDATE public.chat_conversations SET updated_at = now() WHERE id = NEW.conversation_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER touch_chat_conversation
  AFTER INSERT ON chat_turns
  FOR EACH ROW EXECUTE FUNCTION touch_chat_conversation();
