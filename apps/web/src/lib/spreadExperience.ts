export interface SpreadExperience {
  organizationModel: string[];
  revealFocus: string;
  readingMechanism: string;
  evidencePath: string;
}

const SPREAD_EXPERIENCES: Record<string, SpreadExperience> = {
  single: {
    organizationModel: [
      "单一焦点",
      "当下最需要被照亮的线索",
      "回到现实感受验证",
    ],
    revealFocus:
      "单牌启示会把注意力放在一个核心位置。先留意这张牌与你当下处境最有共鸣的部分，再回到现实感受验证。",
    readingMechanism:
      "这张牌描绘的情境，可能和你最近的某段经历相呼应。",
    evidencePath:
      "对照这张牌的画面与正逆位，看看哪处细节呼应了你的感受。",
  },
  "holy-triangle": {
    organizationModel: ["过去", "现在", "潜在流向"],
    revealFocus:
      "圣三角形会把随机牌面放进过去、现在与潜在流向。请先看这条时间与因果路径是否成立。",
    readingMechanism:
      "圣三角形会按过去、现在与潜在流向阅读，把随机牌面放进一条可复核的时间与因果路径。",
    evidencePath:
      "从过去到现在，哪些做法一直在延续？这些变化又提示了哪些可能的走向？",
  },
  "four-aspects": {
    organizationModel: ["身体", "情感", "心智", "精神"],
    revealFocus:
      "四个面向会把同一议题拆成身体、情感、心智与精神四层。请先观察哪一层最亮，哪一层最有阻力。",
    readingMechanism:
      "四个面向会把随机牌面拆入身体、情感、心智与精神四层，让同一问题先被分层观看，再进入综合。",
    evidencePath:
      "把四张牌放在一起看，哪些需要彼此支持，哪些需要取舍？",
  },
  "seven-card": {
    organizationModel: [
      "时间线",
      "答案 / 结果主轴",
      "外部气候 / 主观投射张力",
    ],
    revealFocus:
      "七张牌会先抓答案与结果主轴，再回看时间线如何把它推出来，并分清外部气候与内在投射。",
    readingMechanism:
      "七张牌会先看时间线，再抓答案 / 结果主轴，并分辨外部气候与希望恐惧之间的张力。",
    evidencePath:
      "把时间线与答案、结果两张牌对照，再区分外部处境和自己的期待。",
  },
  "celtic-cross": {
    organizationModel: [
      "核心 / 挑战",
      "意识 / 潜意识",
      "时间线",
      "自我 / 环境 / 希望恐惧 / 结果",
    ],
    revealFocus:
      "赛尔特十字会把问题展开成多层剖面。请先找核心与挑战，再看意识、潜意识、时间线和外部位置如何互相牵动。",
    readingMechanism:
      "赛尔特十字会从核心与挑战展开，再对照意识、潜意识、时间线、自我、环境、希望恐惧与结果。",
    evidencePath:
      "先看核心和挑战，再对照内在动机、外部处境和时间线，找出影响结果的线索。",
  },
};

export function getSpreadExperience(
  spreadId: string,
  spreadName: string,
  positionNames: string[],
): SpreadExperience {
  return SPREAD_EXPERIENCES[spreadId] ?? {
    organizationModel: positionNames,
    revealFocus:
      `${spreadName} 中，每张牌对应一个位置。可以先找出最吸引你的那张牌。`,
    readingMechanism:
      `${spreadName} 把每张牌和它所在的位置联系起来，帮助你从不同角度理解问题。`,
    evidencePath:
      "对照各个位置，看看哪些牌互相呼应，哪些地方还需要更多信息。",
  };
}
