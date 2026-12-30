import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';

import { plain, categories, type Category } from './categories';
import { supabase } from './supabase';

export type Role = 'host' | 'editor' | 'viewer';
export type VoteKind = 'up' | 'love' | 'must';
export type Person = { id: string; name: string; role: Role };
export type Plan = {
  id: string;
  name: string;
  archived: boolean;
  people: Person[];
  myRole: Role;
  pin: string | null;
  joinAs: Role;
  canEdit: boolean;
};
export type Spot = { lat: number; lng: number };
export type Comment = {
  id: string;
  author: string;
  name: string;
  body: string;
  replyTo: string | null;
  reactions: { emoji: string; user: string }[];
};
export type Idea = {
  id: string;
  planId: string | null;
  addedBy: string;
  adder: string;
  name: string;
  note: string;
  link: string | null;
  category: Category;
  place: string | null;
  spot: Spot | null;
  photo: string | null;
  votes: { user: string; name: string; kind: VoteKind }[];
  comments: Comment[];
};

type Loaded = { name: string; plans: Plan[]; ideas: Idea[] };
type Answer = { error: { code?: string } | null; status: number };

const OFFLINE = "Can't reach Itergo. Check your internet and try again.";

export function explainAnswer({ error, status }: Answer) {
  if (!error) return null;
  if (status === 0) return OFFLINE;
  if (error.code === '42501') return "You can't change this plan. Ask the host.";
  return 'That did not work. Try again.';
}

async function load(me: string): Promise<Loaded | string> {
  const [profile, plans, ideas] = await Promise.all([
    supabase.from('profiles').select('name').eq('id', me).single(),
    supabase
      .from('plans')
      .select('id, name, archived_at, members(role, user_id, joined_at, profiles(name)), invites(pin, role)')
      .order('created_at', { ascending: false }),
    supabase
      .from('ideas')
      .select(
        `id, plan_id, added_by, name, note, link, category, place, lat, lng, photo,
        adder:profiles!added_by(name),
        votes(user_id, kind, profiles(name)),
        comments(id, author, body, reply_to, created_at, profiles!author(name), reactions(emoji, user_id))`,
      )
      .order('created_at', { ascending: false }),
  ]);
  const failed = [profile, plans, ideas].find(({ error }) => error);
  if (failed) return failed.status === 0 ? OFFLINE : "Couldn't load your places. Try again.";

  return {
    name: profile.data!.name,
    plans: plans.data!.map((plan: any) => {
      const people: Person[] = plan.members
        .sort((a: any, b: any) => a.joined_at.localeCompare(b.joined_at))
        .map((m: any) => ({ id: m.user_id, name: m.profiles.name, role: m.role }));
      const myRole = people.find((p) => p.id === me)?.role ?? 'viewer';
      return {
        id: plan.id,
        name: plan.name,
        archived: !!plan.archived_at,
        people,
        myRole,
        pin: plan.invites?.pin ?? null,
        joinAs: plan.invites?.role ?? 'editor',
        canEdit: myRole !== 'viewer' && !plan.archived_at,
      };
    }),
    ideas: ideas.data!.map((idea: any) => ({
      id: idea.id,
      planId: idea.plan_id,
      addedBy: idea.added_by,
      adder: idea.added_by === me ? 'You' : idea.adder.name,
      name: idea.name,
      note: idea.note,
      link: idea.link,
      category: idea.category,
      place: idea.place,
      spot: idea.lat === null ? null : { lat: idea.lat, lng: idea.lng },
      photo: idea.photo,
      votes: idea.votes.map((v: any) => ({
        user: v.user_id,
        name: v.user_id === me ? 'You' : (v.profiles?.name ?? 'Someone who left'),
        kind: v.kind,
      })),
      comments: idea.comments
        .sort((a: any, b: any) => a.created_at.localeCompare(b.created_at))
        .map((c: any) => ({
          id: c.id,
          author: c.author,
          name: c.author === me ? 'You' : (c.profiles?.name ?? 'Someone who left'),
          body: c.body,
          replyTo: c.reply_to,
          reactions: c.reactions.map((r: any) => ({ emoji: r.emoji, user: r.user_id })),
        })),
    })),
  };
}

type PlansState = Loaded & {
  me: string;
  ready: boolean;
  problem: string | null;
  refresh: () => Promise<void>;
  act: (request: PromiseLike<Answer>) => Promise<string | null>;
};

const PlansContext = createContext<PlansState>(null!);

export const usePlans = () => use(PlansContext);

export function PlansProvider({ me, children }: PropsWithChildren<{ me: string }>) {
  const [data, setData] = useState<Loaded | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const turn = ++latest.current;
    const result = await load(me);
    if (turn !== latest.current) return;
    if (typeof result === 'string') {
      setProblem(result);
    } else {
      setProblem(null);
      setData(result);
    }
  }, [me]);

  const act = useCallback(
    async (request: PromiseLike<Answer>) => {
      const mistake = explainAnswer(await request);
      if (!mistake) await refresh();
      return mistake;
    },
    [refresh],
  );

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const soon = () => {
      clearTimeout(timer);
      timer = setTimeout(refresh, 100);
    };
    soon();
    const channel = supabase
      .channel(`plans-${me}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'plans' }, soon)
      .subscribe((status) => status === 'SUBSCRIBED' && soon());
    const awake = AppState.addEventListener('change', (state) => state === 'active' && soon());
    return () => {
      clearTimeout(timer);
      awake.remove();
      supabase.removeChannel(channel);
    };
  }, [me, refresh]);

  const value = {
    ...(data ?? { name: '', plans: [], ideas: [] }),
    me,
    ready: !!data,
    problem,
    refresh,
    act,
  };
  return <PlansContext value={value}>{children}</PlansContext>;
}

export function search(ideas: Idea[], plans: Plan[], text: string) {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return ideas.filter((idea) => {
    const plan = plans.find((p) => p.id === idea.planId)?.name ?? 'just you';
    const all = plain([idea.name, idea.note, idea.adder, plan, categories[idea.category]].join(' '));
    return words.every((word) => all.includes(word));
  });
}

const WEIGHT = { up: 1, love: 2, must: 3 };

export const wanted = (idea: Idea) => idea.votes.reduce((sum, { kind }) => sum + WEIGHT[kind], 0);

export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
