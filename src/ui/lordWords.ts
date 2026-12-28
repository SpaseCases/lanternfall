// 9s: what the warlords say, each in his own voice, and what the player's ruler answers. Words only: the
// numbers and what each answer does come from src/sim/parley.ts.
//   The Torchman is friendly about it. The Grey Widow is polite. The Hammer is blunt and keeps his word.
//   The Red Rider talks too much. Plain speech a person would say out loud: no slogans, no neat
//   closing lines (owner, 2026-12-23: "make it sound not so ai").

import type { LordId } from '../sim/config.ts';
import type { NobleId } from '../sim/noble.ts';
import type { LordMoment, ParleyKind } from '../sim/types.ts';

interface Voice {
  /** The parley's words; {n} is what he asks, with its name ("24 gold"). */
  parley: Record<ParleyKind, readonly string[]>;
  /** The label of the answer that talks back to a demand or a threat. */
  back: { demand: string; threat: string };
  said: Record<LordMoment, string>;
  /** 34: as your prisoner: the day he is taken, in the dungeon, when he's at work on a bar, and when it is loose. */
  held: readonly [string, string, string, string];
}

export const VOICES: Record<LordId, Voice> = {
  torch: {
    parley: {
      demand: ['I was up on the ridge last night looking at your town. You keep a lot of lamps burning down there.', 'Send me {n} and we’ll leave it alone this time.'],
      threat: ['My lads have been boiling pitch all week and they’re keen to use it. I can’t hold all of them back.', 'If you leave {n} by the old road, I’ll make some of them stay behind.'],
      truce: ['Half my men have burnt hands and the rest are sick of the smoke. We could do with some time at home.', 'Give us {n} and we’ll stay out of your way for a while.'],
    },
    back: { demand: '“Come and try it”', threat: '“I don’t believe you”' },
    said: {
      met: 'I’m the one they call the Torchman. I expect you’ve seen the smoke from the last place.',
      seen: 'We’re here! Get the torches lit, boys, and start with the roofs.',
      broke: 'I know what we agreed. The men wanted to come and I wasn’t going to stop them.',
      kept: 'We said we’d stay home, so we’re staying home. See you next time.',
      won: 'That went up nicely. We’ll be back when you’ve built it again.',
      lost: 'All right, that’s enough, we’re going. You were quick with the water, I’ll give you that.',
      fell: 'You’ve got me. Let the fire burn down on its own, would you? I always liked that part.',
    },
    held: [
      'All right, you’ve got me. Mind the beard, that rope’s been near pitch.',
      'It’s damp down here. I haven’t been this far from a fire in years.',
      'Scratches? Those were there when I came. Could I have a candle?',
      'You look worried. I’d keep that lantern where I can’t reach it.',
    ],
  },
  widow: {
    parley: {
      demand: ['I hope this finds you well. I walked round your walls on Tuesday night and nobody stopped me.', 'I would like {n}, please. If I have it by tomorrow, I won’t need to come back.'],
      threat: ['My archers have been asking me where your guards stand at night. I haven’t decided how much to tell them.', 'Send {n} and I will bring only a few of them.'],
      truce: ['It has been a hard year and I have too many people to feed. I would rather not fight you as well.', 'If you can spare {n}, we will keep to our side of the valley.'],
    },
    back: { demand: '“We’ll be watching for you”', threat: '“Tell them what you like”' },
    said: {
      met: 'We haven’t spoken before. People here call me the Grey Widow. I have been watching your town for some time.',
      seen: 'Good evening. Please keep your people indoors, and this will be over sooner.',
      broke: 'I told you we wouldn’t come, and I’m sorry. My people were hungry.',
      kept: 'You kept your side, so I am keeping mine. Nobody will come tonight.',
      won: 'We have what we came for. I am sorry about the wall.',
      lost: 'You were ready for us. I didn’t expect that. We’re leaving now.',
      fell: 'So that’s that. Please see that my people get home. They only did what I asked.',
    },
    held: [
      'You fight well. I won’t be any trouble. Could somebody fetch my shawl?',
      'Thank you for the blanket. Your guard has a cough, somebody should look at it.',
      'I sleep badly, so I hear everything. The watch changes at midnight, doesn’t it?',
      'I don’t think I’ll be staying much longer. You have been very kind.',
    ],
  },
  hammer: {
    parley: {
      demand: ['I’ve looked at your gate. I could have it down in a morning.', 'Give me {n} and I won’t bother.'],
      threat: ['We’ve built a new ram and I’m bringing it to you. I’ve got plenty of men to push it.', 'For {n} I’ll leave some of them here to work.'],
      truce: ['I’ve got my own roof to mend before the snow. I don’t want to fight this season.', 'Send {n} and I’ll leave you be. You have my word on it.'],
    },
    back: { demand: '“It’s a better gate than you think”', threat: '“Bring it, then”' },
    said: {
      met: 'I’m the Hammer. I take down walls. I’ll be coming to see yours.',
      seen: 'Bring the ram up. You people behind the gate, you should move.',
      broke: 'I gave you my word and I’ve broken it. You can be angry about that.',
      kept: 'I said I’d stay home. I’m home.',
      won: 'It held longer than I thought it would. Build it thicker next time.',
      lost: 'That’s a good wall. We’re done here. Leave the ram, it’s broken.',
      fell: 'Well, you did it properly. Not many people could have.',
    },
    held: [
      'You put me on my back. That hasn’t happened since I was a boy.',
      'So this is your wall from the inside. It’s not bad.',
      'Good stone, this. I’ve been leaning on it all morning.',
      'That bar was never set right. I’d have sacked the man who did it.',
    ],
  },
  rider: {
    parley: {
      demand: ['I’ve got a bet on with my brother that I can clear out your furthest farm before your lot are out of bed.', 'It’s worth {n} to me. Pay me that and I’ll tell him I lost.'],
      threat: ['We’re riding your way soon, thirty of us, or it might be forty. I haven’t counted lately.', 'Put out {n} for the horses and I’ll leave the slow ones at home.'],
      truce: ['The horses are worn out and I owe money to some people, so I need to keep my head down.', 'Lend me {n} and I’ll leave your farms alone. I mean it, mostly.'],
    },
    back: { demand: '“You’d lose that bet”', threat: '“You haven’t got thirty”' },
    said: {
      met: 'Hello! I’m the Red Rider. You’ve got some lovely farms out there, and nobody guarding them.',
      seen: 'Go on, go on, get to the barns before they’ve got their boots on!',
      broke: 'Yes, I know, the truce. I was going to stick to it, but then I saw your sheep.',
      kept: 'I bet you thought I’d turn up today. So did my brother, and now he owes me.',
      won: 'Thanks for all this! We can’t carry any more, so we’re off.',
      lost: 'Back, get back! Who told them to bring the long spears?',
      fell: 'Ah, well, I had a good run. Somebody look after my horse, please. She likes apples.',
    },
    held: [
      'Is my horse all right? Never mind me, somebody go and look at the horse.',
      'Do you play dice? The guard does, and he owes me his boots.',
      'That noise? It’s only me dancing. There’s nothing else to do all day.',
      'I’ll bet you ten gold I’m home by tomorrow night. No? Shame.',
    ],
  },
};

/** What your ruler sends back: when he pays, haggles, talks back or refuses. */
export type Stance = 'pay' | 'half' | 'back' | 'refuse';
export const STANCE: Record<ParleyKind, readonly Stance[]> = { demand: ['pay', 'back', 'refuse'], threat: ['pay', 'back', 'refuse'], truce: ['pay', 'half', 'refuse'] };
export const REPLIES: Record<NobleId, Record<Stance, string>> = {
  frontier: {
    pay: 'Give it to him. I don’t like it, but we can make that back by the end of the month.',
    half: 'We can manage half. Tell him I’ve got families here who need the rest.',
    back: 'My family has had worse people than you at the door. Come if you’re coming.',
    refuse: 'No. We worked for that and we’re keeping it.',
  },
  bastion: {
    pay: 'Pay him. I’m not losing good soldiers over that much.',
    half: 'Tell him he can have half. If he wants more he can come and ask me himself.',
    back: 'I’ve held a wall since I was sixteen. Tell him to bring everyone he’s got.',
    refuse: 'He gets nothing from me. See the rider out.',
  },
  merchant: {
    pay: 'That’s cheaper than mending the town afterwards. Count it out for him.',
    half: 'He’s asked for double what he expects to get. Offer him half and see.',
    back: 'I’ve had tougher letters than this from the wool guild. Tell him no, and tell him I laughed.',
    refuse: 'I’m not buying. Thank the rider for his trouble.',
  },
  royal: {
    pay: 'Let him have it. I’d rather lose that than have to visit another widow.',
    half: 'Could we say half? I think that’s fair to both of us, and we could be done today.',
    back: 'I know everybody in this town, and every one of them would stand up to you. So will I.',
    refuse: 'I’m sorry, but no. It isn’t mine to give away.',
  },
  highland: {
    pay: 'Fine, take it. We’ll dig up more next week.',
    half: 'You can have half, and you’re lucky I’m in a good mood.',
    back: 'Come up here and say that to me. I’ll wait.',
    refuse: 'No chance. Off you go, and watch the loose stones on the way down.',
  },
  river: {
    pay: 'We’ve lost more than that to the river in one night. Let him have it.',
    half: 'It’s been a wet year and we haven’t got all of that. He can have half.',
    back: 'We’ve been flooded out six times and we’re still here. I’m not leaving for you.',
    refuse: 'We need it for the spring. Tell him no from me.',
  },
};

/** The words of a parley with its price in. */
export const parleyWords = (lord: LordId, kind: ParleyKind, price: string): string[] => VOICES[lord].parley[kind].map((w) => w.replace('{n}', price)).map((w) => w[0]!.toUpperCase() + w.slice(1));
