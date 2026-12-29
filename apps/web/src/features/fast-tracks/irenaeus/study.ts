// "Start here" and the topics are the words of the owner's chosen design, carried over as they
// are (docs/specs/017-irenaeus FR-005, FR-007). The stops and parts place them in the scene
// (data-model.md "Study data"). Passages are [book, chapter, section].

export type At = readonly [book: number, chapter: number, section: number];

export interface Study {
  intro: {
    title: string;
    lead: string;
    chain: readonly (readonly [name: string, note: string])[];
    times: readonly (readonly [when: string, what: string])[];
    quotes: readonly { text: string; from: string }[];
    works: readonly (readonly [name: string, note: string])[];
    care: string;
    sources: string;
  };
  topics: readonly Topic[];
}

export interface Topic {
  id: string;
  name: string;
  short: string;
  answer: string;
  /** Key phrases, shown bold in the passage they name. */
  say: readonly { at: At; t: string }[];
  where: readonly At[];
  research: readonly { from: string; text: string }[];
  /** "Read with care", or empty. */
  differ: string;
  bible: readonly (readonly [book: string, chapter: number, verses: string])[];
}

export const STUDY: Study = {
  intro: {
    title: 'Who was Irenaeus, and when?',
    lead: 'He grew up in Asia Minor, moved to Gaul, and led the church at Lyons in the late 2nd century. As a boy he listened to Polycarp, who had known the apostle John.',
    chain: [
      ['Jesus', 'crucified and raised, about AD 30–33'],
      ['John', 'the disciple, alive until Trajan’s reign (began 98)'],
      ['Polycarp', 'bishop of Smyrna, died about 155'],
      ['Irenaeus', 'heard Polycarp as a boy, wrote about 180'],
    ],
    times: [
      ['About 30–33', 'Jesus is crucified and raised.'],
      ['About 30–100', 'The apostles preach, and the New Testament is written.'],
      ['About 95', 'John’s Revelation. Irenaeus calls this “almost in our day” (V.30.3).'],
      ['About 130', 'Irenaeus is born in Asia Minor. Estimates differ.'],
      ['About 135–150', 'As a boy he hears Polycarp.'],
      ['About 155', 'Polycarp is martyred.'],
      ['177', 'Persecution at Lyons. Irenaeus soon follows Pothinus as bishop.'],
      ['About 180', 'He writes Against Heresies, some 150 years after the resurrection.'],
      ['About 200', 'Irenaeus dies. How and when is uncertain.'],
    ],
    quotes: [
      {
        text: 'and the accounts which he gave of his intercourse with John and with the others who had seen the Lord',
        from: 'Irenaeus remembering Polycarp, letter to Florinus (late 2nd century), in Eusebius, Church History V.20.6 (early 4th century)',
      },
      {
        text: 'For that was seen no very long time since, but almost in our day, towards the end of Domitian’s reign.',
        from: 'Against Heresies V.30.3 (late 2nd century), on John’s vision',
      },
    ],
    works: [
      [
        'Against Heresies',
        'About 180. Five books answering Gnostic and other teachers. Written in Greek; the whole work survives in an old Latin translation. This is the text below.',
      ],
      [
        'Demonstration of the Apostolic Preaching',
        'A short summary of the faith for a friend, Marcian. Long lost, then found in an Armenian manuscript in 1904 and published in 1907. Not included here.',
      ],
      [
        'Letters and other works',
        'Among them letters to Florinus and to Victor of Rome. Known mostly through pieces quoted by Eusebius.',
      ],
    ],
    care: 'The dates marked “about” are estimates. Some scholars also ask whether the John that Polycarp knew was the apostle or another elder of that name. Irenaeus says he was the Lord’s disciple.',
    sources:
      'Sources: Against Heresies II.22.5, III.3.4, V.30.3; Eusebius, Church History V.5, V.20, V.26, with the editor’s notes (1890); J. Armitage Robinson’s introduction to the Demonstration (1920).',
  },
  topics: [
    {
      id: 'one-god',
      name: 'One God, the Creator',
      short: 'One God',
      answer:
        'Irenaeus answers teachers who split God in two. The God who made heaven and earth is the Father whom Jesus made known.',
      say: [
        {
          at: [2, 1, 1],
          t: 'He is the only God, the only Lord, the only Creator, the only Father',
        },
      ],
      where: [
        [2, 1, 1],
        [2, 9, 1],
        [3, 9, 1],
      ],
      research: [
        {
          from: 'Week 1–4 study',
          text: 'Irenaeus argues that God needed no angels or lesser instruments in creation because His Word was fully sufficient to form all things.',
        },
      ],
      differ: '',
      bible: [
        ['Genesis', 1, '1'],
        ['John', 1, '1-3'],
      ],
    },
    {
      id: 'mosaic',
      name: 'The king and the fox',
      short: 'The mosaic',
      answer:
        'False teachers use real Scripture and rearrange it. Irenaeus compares this to taking apart a jewelled picture of a king and remaking it as a fox.',
      say: [
        {
          at: [1, 8, 1],
          t: 'a beautiful image of a king',
        },
      ],
      where: [
        [1, 8, 1],
        [1, 9, 1],
      ],
      research: [],
      differ:
        'His opponents are known to us partly through him. Read his reports as an opponent’s account, and weigh them beside their own writings where those survive.',
      bible: [['2 Timothy', 2, '15']],
    },
    {
      id: 'one-faith',
      name: 'One faith in every place',
      short: 'One faith',
      answer:
        'The Church is spread across the world in many languages, yet holds one faith received from the apostles.',
      say: [
        {
          at: [1, 10, 1],
          t: 'has received from the apostles and their disciples this faith',
        },
        {
          at: [1, 10, 2],
          t: 'the import of the tradition is one and the same',
        },
      ],
      where: [
        [1, 10, 1],
        [1, 10, 2],
      ],
      research: [],
      differ: '',
      bible: [
        ['Jude', 1, '3'],
        ['Ephesians', 4, '4-6'],
      ],
    },
    {
      id: 'apostles',
      name: 'What the apostles handed on',
      short: 'The apostles',
      answer:
        'The apostles preached first and then wrote, after the Holy Spirit came on them. What they handed down is public, not secret.',
      say: [
        {
          at: [3, 1, 1],
          t: 'had perfect knowledge',
        },
        {
          at: [3, 3, 1],
          t: 'the tradition of the apostles manifested throughout the whole world',
        },
      ],
      where: [
        [3, 1, 1],
        [3, 2, 1],
        [3, 3, 1],
        [3, 4, 1],
      ],
      research: [],
      differ:
        'Catholic, Orthodox, and Protestant readers weigh Book III differently, above all what it says about tradition, bishops, and the church at Rome. Irenaeus is a late 2nd-century witness. Scripture remains the standard (2 Timothy 3:16–17).',
      bible: [
        ['2 Timothy', 3, '16-17'],
        ['2 Timothy', 2, '2'],
      ],
    },
    {
      id: 'polycarp',
      name: 'Polycarp and the chain of witnesses',
      short: 'Polycarp',
      answer:
        'Irenaeus says he saw Polycarp in his youth, and that Polycarp learned from the apostles.',
      say: [
        {
          at: [3, 3, 4],
          t: 'whom I also saw in my early youth',
        },
      ],
      where: [
        [3, 3, 3],
        [3, 3, 4],
      ],
      research: [],
      differ: '',
      bible: [['2 Timothy', 2, '2']],
    },
    {
      id: 'four',
      name: 'Four Gospels',
      short: 'Four Gospels',
      answer: 'The Church has one Gospel in four forms, held together by one Spirit.',
      say: [
        {
          at: [3, 11, 8],
          t: 'the Gospel under four aspects, but bound together by one Spirit',
        },
      ],
      where: [[3, 11, 8]],
      research: [],
      differ:
        'His reasons from four winds and four regions persuade few readers today. The passage is still early evidence that the four Gospels were received together.',
      bible: [['Revelation', 4, '6-8']],
    },
    {
      id: 'adam',
      name: 'Adam: made to grow',
      short: 'Adam',
      answer:
        'Humanity was made young, meant to grow up into what God intended. Obedience and trust were the way of life.',
      say: [
        {
          at: [4, 39, 1],
          t: 'It is good to obey God, and to believe in Him',
        },
      ],
      where: [
        [4, 38, 1],
        [4, 39, 1],
        [3, 23, 6],
      ],
      research: [
        {
          from: 'Week 1–4 study',
          text: "Irenaeus contrasts the serpent's promise with the moral meaning of the command: obedience and trust are life, while disobedience is death.",
        },
        {
          from: 'Week 1–4 study',
          text: "Death thus limits sin's duration while leaving room for eventual restoration through resurrection.",
        },
      ],
      differ:
        'Irenaeus speaks of Adam as childlike (4.38). Later Western teaching, especially Augustine’s (late 4th to early 5th century), stresses a more mature first state and a graver fall. Weigh both beside Genesis 2–3 and Romans 5.',
      bible: [
        ['Genesis', 3, ''],
        ['Romans', 5, '12-21'],
      ],
    },
    {
      id: 'law',
      name: 'The law and the two covenants',
      short: 'The law',
      answer: 'One God gave both covenants. The Ten Commandments remain, and Christ deepens them.',
      say: [
        {
          at: [4, 15, 1],
          t: 'by means of the Decalogue',
        },
      ],
      where: [
        [4, 9, 1],
        [4, 15, 1],
        [4, 16, 4],
      ],
      research: [
        {
          from: 'Week 7, Galatians',
          text: 'the Ten Commandments remain, with "extension and increase, but not abrogation"',
        },
      ],
      differ: '',
      bible: [
        ['Matthew', 5, '17'],
        ['Galatians', 3, '24'],
      ],
    },
    {
      id: 'christ',
      name: 'Christ sums up all things',
      short: 'Summing up',
      answer:
        'Irenaeus calls it recapitulation: Christ goes back over Adam’s road, wins where Adam lost, and gathers all things up in himself.',
      say: [
        {
          at: [3, 18, 7],
          t: 'unless man had been joined to God, he could never have become a partaker of incorruptibility',
        },
        {
          at: [5, 21, 1],
          t: 'summed up all things',
        },
      ],
      where: [
        [3, 18, 1],
        [3, 18, 7],
        [5, 21, 1],
      ],
      research: [
        {
          from: 'Week 1–4 study',
          text: "Irenaeus reads Genesis 3:15 as fulfilled in Christ, who recapitulates humanity's conflict with the serpent and crushes the enemy who led Adam captive.",
        },
      ],
      differ: '',
      bible: [
        ['Ephesians', 1, '10'],
        ['1 Corinthians', 15, '45-49'],
      ],
    },
    {
      id: 'eve-mary',
      name: 'Eve and Mary',
      short: 'Eve and Mary',
      answer: 'Eve’s disobedience is answered by Mary’s obedience at the angel’s word.',
      say: [
        {
          at: [3, 22, 4],
          t: 'knot of Eve’s disobedience was loosed by the obedience of Mary',
        },
      ],
      where: [
        [3, 22, 4],
        [5, 19, 1],
      ],
      research: [],
      differ:
        'Christians differ sharply over what this comparison means for Mary. In it her part is her obedience to God’s word; Scripture names Christ as the one mediator (1 Timothy 2:5).',
      bible: [
        ['Luke', 1, '38'],
        ['1 Timothy', 2, '5'],
      ],
    },
    {
      id: 'tree',
      name: 'Tree and cross',
      short: 'The cross',
      answer:
        'What was lost by a tree is won back on a tree: the obedience of the cross answers the disobedience in the garden.',
      say: [
        {
          at: [5, 16, 3],
          t: 'through that obedience which was [wrought out] upon the tree',
        },
      ],
      where: [
        [5, 16, 3],
        [5, 17, 3],
        [5, 19, 1],
      ],
      research: [],
      differ: '',
      bible: [
        ['Philippians', 2, '8'],
        ['Colossians', 2, '14'],
      ],
    },
    {
      id: 'glory',
      name: 'A living man',
      short: 'God’s glory',
      answer:
        'The Word and the Spirit, whom Irenaeus calls God’s own hands, bring people to see God and so to live.',
      say: [
        {
          at: [4, 20, 7],
          t: 'the glory of God is a living man',
        },
      ],
      where: [
        [4, 20, 1],
        [4, 20, 7],
      ],
      research: [],
      differ:
        '“The glory of God is a living man” is often quoted alone. The same sentence goes on to say that this life consists in beholding God.',
      bible: [['John', 17, '3']],
    },
    {
      id: 'spirit',
      name: 'The Spirit and his gifts',
      short: 'The Spirit',
      answer:
        'Where the Church is, there the Spirit is. Irenaeus says many in his day prophesied and spoke in all kinds of languages.',
      say: [
        {
          at: [3, 24, 1],
          t: 'where the Church is, there is the Spirit of God',
        },
        {
          at: [5, 6, 1],
          t: 'who through the Spirit speak all kinds of languages',
        },
      ],
      where: [
        [3, 24, 1],
        [5, 6, 1],
      ],
      research: [],
      differ:
        'Christians differ on whether these gifts continue, and on what kind of tongues he means. The text says “many brethren,” not all.',
      bible: [['1 Corinthians', 12, '4-11']],
    },
    {
      id: 'resurrection',
      name: 'The body raised',
      short: 'Resurrection',
      answer:
        'Irenaeus says that our bodies, fed by the bread and cup, will be raised. God saves the whole person he made.',
      say: [
        {
          at: [5, 2, 3],
          t: 'shall rise at their appointed time',
        },
      ],
      where: [
        [5, 2, 3],
        [5, 6, 1],
      ],
      research: [],
      differ: '',
      bible: [
        ['1 Corinthians', 15, '53'],
        ['Romans', 8, '23'],
      ],
    },
    {
      id: 'new-creation',
      name: 'A renewed world',
      short: 'New creation',
      answer: 'The book ends with creation renewed and humanity brought at last to the Father.',
      say: [
        {
          at: [5, 36, 3],
          t: 'the creation shall be free from the bondage of corruption',
        },
      ],
      where: [
        [5, 36, 3],
        [5, 32, 1],
      ],
      research: [],
      differ:
        'Irenaeus expects an earthly reign of the saints before the end. Christians still disagree about this; many read those promises differently.',
      bible: [
        ['Revelation', 20, '1-6'],
        ['Romans', 8, '19-21'],
      ],
    },
  ],
};

export interface Stop {
  topic: string;
  at: At;
  /** In the drawing's 1200 by 600 units. */
  x: number;
  y: number;
  /** The label stands over the stop, not under it. */
  above?: boolean;
}

export const STOPS: readonly Stop[] = [
  { topic: 'mosaic', at: [1, 8, 1], x: 118, y: 452 },
  { topic: 'one-faith', at: [1, 10, 1], x: 150, y: 385, above: true },
  { topic: 'one-god', at: [2, 1, 1], x: 420, y: 325, above: true },
  { topic: 'apostles', at: [3, 1, 1], x: 590, y: 500 },
  { topic: 'christ', at: [3, 18, 7], x: 700, y: 265, above: true },
  { topic: 'law', at: [4, 15, 1], x: 775, y: 430 },
  { topic: 'glory', at: [4, 20, 7], x: 860, y: 505 },
  { topic: 'resurrection', at: [5, 2, 3], x: 925, y: 320 },
  { topic: 'new-creation', at: [5, 36, 3], x: 960, y: 225, above: true },
];

/** The topics that have no stop, each shown beside one chapter (docs/specs/018-irenaeus-chapters). */
export const ASIDES: readonly { topic: string; at: readonly [book: number, chapter: number] }[] = [
  { topic: 'polycarp', at: [3, 3] },
  { topic: 'four', at: [3, 11] },
  { topic: 'eve-mary', at: [3, 22] },
  { topic: 'spirit', at: [3, 24] },
  { topic: 'adam', at: [4, 39] },
  { topic: 'tree', at: [5, 16] },
];

/** A "Read with care" box beside chapters that have no topic (spec 015, "Wording"). */
export const CARE: { text: string; at: readonly (readonly [book: number, chapter: number])[] } = {
  text: 'Irenaeus speaks here of “the Jews” as one guilty people whom God has rejected. Words like these were later used to excuse cruelty to Jewish people. Set them beside Romans 11, where Paul says that God has not cast away his people, and warns Gentile believers not to boast.',
  at: [
    [3, 21],
    [4, 4],
    [4, 18],
    [4, 28],
    [4, 36],
  ],
};

export const topicOf = (id: string): Topic => STUDY.topics.find((topic) => topic.id === id)!;

/** One for each book, with the stop it starts at, counted from 0. */
export const PARTS: readonly { book: number; sub: string; from: number }[] = [
  { book: 1, sub: 'Exposing the teachers', from: 0 },
  { book: 2, sub: 'Answering them by reason', from: 2 },
  { book: 3, sub: 'The apostles’ witness', from: 3 },
  { book: 4, sub: 'The Lord’s own words', from: 5 },
  { book: 5, sub: 'Resurrection and the end', from: 7 },
];
