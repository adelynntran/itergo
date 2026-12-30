import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { usePlans, type Comment, type Idea, type Plan } from '@/lib/plans';
import { supabase } from '@/lib/supabase';
import { line } from '@/theme';

import { Button, Choices, Field, Problem, TextButton, Txt } from './ui';

const EMOJI = ['👍', '❤️', '😂', '🎉', '👀'];

export function Comments({ idea, plan }: { idea: Idea; plan: Plan }) {
  const { act } = usePlans();
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<Comment | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (busy || !text.trim()) return;
    setBusy(true);
    const mistake = await act(
      supabase
        .from('comments')
        .insert({ idea_id: idea.id, body: text.trim(), reply_to: replyTo?.id ?? null }),
    );
    setProblem(mistake);
    setBusy(false);
    if (mistake) return;
    setText('');
    setReplyTo(null);
  }

  const first = idea.comments.filter((c) => !c.replyTo);
  return (
    <>
      <Txt bold>Comments</Txt>
      {first.length === 0 && <Txt quiet>Nobody said anything yet.</Txt>}
      {first.map((comment) => (
        <View key={comment.id} style={styles.thread}>
          <One comment={comment} plan={plan} onReply={() => setReplyTo(comment)} />
          {idea.comments
            .filter((c) => c.replyTo === comment.id)
            .map((reply) => (
              <View key={reply.id} style={styles.reply}>
                <One comment={reply} plan={plan} />
              </View>
            ))}
        </View>
      ))}
      {!plan.archived && (
        <>
          <Field
            label={replyTo ? `Reply to ${replyTo.name}` : 'Say something'}
            value={text}
            onChangeText={setText}
            onSubmitEditing={send}
            maxLength={1000}
          />
          <Problem>{problem}</Problem>
          <Button label={replyTo ? 'Reply' : 'Send'} onPress={send} busy={busy} quiet />
          {replyTo && <TextButton label="Don't reply" onPress={() => setReplyTo(null)} />}
        </>
      )}
    </>
  );
}

type OneProps = { comment: Comment; plan: Plan; onReply?: () => void };

function One({ comment, plan, onReply }: OneProps) {
  const { me, act } = usePlans();
  const [reacting, setReacting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const has = (emoji: string) =>
    comment.reactions.some((r) => r.emoji === emoji && r.user === me);
  const total = (emoji: string) => comment.reactions.filter((r) => r.emoji === emoji).length;
  const shown = EMOJI.filter((emoji) => (reacting || total(emoji) > 0));

  async function react(emoji: string) {
    const table = supabase.from('reactions');
    const mine = { comment_id: comment.id, emoji };
    setReacting(false);
    setProblem(
      await act(has(emoji) ? table.delete().match({ ...mine, user_id: me }) : table.insert(mine)),
    );
  }

  return (
    <View>
      <Txt>
        <Txt bold>{comment.name}: </Txt>
        {comment.body}
      </Txt>
      {shown.length > 0 && (
        <Choices
          label="Reactions"
          options={shown.map((value) => ({ value, label: `${value} ${total(value) || ''}`.trim() }))}
          chosen={has}
          onChoose={plan.archived ? () => {} : react}
        />
      )}
      {!plan.archived && (
        <View style={styles.actions}>
          {onReply && <TextButton label="Reply" onPress={onReply} />}
          <TextButton label={reacting ? 'Never mind' : 'React'} onPress={() => setReacting(!reacting)} />
          {(comment.author === me || plan.myRole === 'host') && (
            <TextButton
              label="Delete"
              onPress={async () =>
                setProblem(await act(supabase.from('comments').delete().eq('id', comment.id)))
              }
            />
          )}
        </View>
      )}
      <Problem>{problem}</Problem>
    </View>
  );
}

const styles = StyleSheet.create({
  thread: { gap: 4 },
  reply: { marginLeft: 12, paddingLeft: 12, borderLeftWidth: 1.5, borderColor: line },
  actions: { flexDirection: 'row', gap: 20 },
});
