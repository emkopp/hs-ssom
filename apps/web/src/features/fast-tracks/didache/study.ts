// The study layer over the Didache: chapter names, the four parts, and the nine topics, with
// their key phrases, class study quotations, and "Read with care" boxes. Do not reword it: a
// test holds its checksum.

export interface Part {
  name: string;
  from: number;
  to: number;
}

export interface Topic {
  id: string;
  name: string;
  answer: string;
  /** Key phrases, each in the verse it names. */
  say: readonly { c: number; v: number; t: string }[];
  /** The verses it is about: chapter and verse. */
  where: readonly (readonly [chapter: number, verse: number])[];
  /** "From class study". */
  research: readonly { from: string; text: string; about?: string }[];
  /** "Read with care". */
  differ?: string;
  /** Verses to set beside it: book, chapter, verses. */
  bible?: readonly (readonly [book: string, chapter: number, verses: string])[];
}

export const CHAPTER_NAMES: readonly string[] = [
  'Two ways, and love first',
  'Do no harm',
  'Small sins, big ends',
  'Life together',
  'The way of death',
  'Carry what you can',
  'Baptism',
  'Fasting and prayer',
  'The Thanksgiving',
  'Prayer after the meal',
  'Testing teachers and prophets',
  'Welcoming travellers',
  'Supporting prophets',
  'The Lord’s Day',
  'Leaders and reproof',
  'Watch for the Lord',
];

export const PARTS: readonly Part[] = [
  {
    name: 'How to live',
    from: 1,
    to: 6,
  },
  {
    name: 'How to worship',
    from: 7,
    to: 10,
  },
  {
    name: 'How to be a church',
    from: 11,
    to: 15,
  },
  {
    name: 'How it ends',
    from: 16,
    to: 16,
  },
];

export const TOPICS: readonly Topic[] = [
  {
    id: 'two-ways',
    name: 'The two ways',
    answer:
      'One leads to life and one to death. The way of life starts with loving God and your neighbour, and goes straight on to praying for enemies.',
    say: [
      {
        c: 1,
        v: 1,
        t: 'There are two ways, one of life and one of death',
      },
      {
        c: 1,
        v: 3,
        t: 'pray for your enemies',
      },
      {
        c: 5,
        v: 1,
        t: 'the way of death is this',
      },
    ],
    where: [
      [1, 1],
      [1, 2],
      [1, 3],
      [5, 1],
      [5, 2],
    ],
    research: [
      {
        from: 'Week 2, Old Testament survey',
        text: 'The way of life joins love of God and neighbor with prayer for enemies, generosity, and active goodness toward those who hate or mistreat believers.',
      },
    ],
  },
  {
    id: 'speech',
    name: 'Heart and speech',
    answer:
      'It repeats the commandments, then traces grave sins back to small ones: anger leads to murder, lust to fornication, grumbling to blasphemy. The remedy it gives is meekness.',
    say: [
      {
        c: 3,
        v: 2,
        t: 'anger leadeth the way to murder',
      },
      {
        c: 3,
        v: 7,
        t: 'be thou meek, since the meek shall inherit the earth',
      },
      {
        c: 2,
        v: 5,
        t: 'fulfilled by deed',
      },
    ],
    where: [
      [2, 2],
      [2, 3],
      [2, 5],
      [3, 2],
      [3, 6],
      [3, 7],
    ],
    research: [
      {
        from: 'Week 2, Old Testament survey',
        text: 'The early Christian teaching repeats commands against murder, adultery, theft, coveting, false witness, and grudges, applying covenant morality to speech, desire, and conduct.',
      },
      {
        from: 'Week 6, Keys of the Kingdom',
        text: 'Early believers taught meekness in speech as a path to inheriting, as Peter does.',
        about: 'On 3.6–8, beside 1 Peter 3:9–10:',
      },
    ],
  },
  {
    id: 'giving',
    name: 'Giving',
    answer:
      'Freely and without grumbling, sharing with a brother in want. It also warns people who take when they have no need.',
    say: [
      {
        c: 4,
        v: 7,
        t: 'Thou shalt not hesitate to give, nor murmur when thou givest',
      },
      {
        c: 4,
        v: 8,
        t: 'thou shalt share all things with thy brother',
      },
    ],
    where: [
      [1, 5],
      [4, 5],
      [4, 6],
      [4, 7],
      [4, 8],
      [13, 4],
    ],
    research: [
      {
        from: 'Week 6, Keys of the Kingdom',
        text: 'Early believers gave without grasping and left the repaying to God.',
      },
    ],
    differ:
      'Chapter 4.6 says giving is a “ransom for thy sins.” Read alone, that can sound as if a gift buys forgiveness. Riddle’s note points only to a later church manual that explains the line with Proverbs 16:6. Weigh it beside Ephesians 2:8–9.',
    bible: [
      ['Proverbs', 16, '6'],
      ['Ephesians', 2, '8-9'],
    ],
  },
  {
    id: 'baptism',
    name: 'Baptism',
    answer:
      'In the name of the Father, the Son, and the Holy Spirit, in running water if they had it. Other water would do, and pouring three times on the head if there was not enough. People fasted first.',
    say: [
      {
        c: 7,
        v: 1,
        t: 'baptize into the name of the Father, and of the Son, and of the Holy Spirit',
      },
      {
        c: 7,
        v: 3,
        t: 'pour out water thrice upon the head',
      },
    ],
    where: [
      [7, 1],
      [7, 2],
      [7, 3],
      [7, 4],
    ],
    research: [],
    differ:
      'Christians differ over how baptism should be done. Riddle reads verses 1–2 as pointing to immersion, and verse 3 as permitting pouring “in certain cases.” The chapter shows both were known. It does not settle which one Scripture requires.',
  },
  {
    id: 'prayer',
    name: 'Prayer and fasting',
    answer: 'Three times a day, using the Lord’s Prayer. They fasted on Wednesdays and Fridays.',
    say: [
      {
        c: 8,
        v: 3,
        t: 'Thrice in the day thus pray',
      },
      {
        c: 8,
        v: 2,
        t: 'as the Lord commanded in His Gospel',
      },
    ],
    where: [
      [8, 1],
      [8, 2],
      [8, 3],
    ],
    research: [
      {
        from: 'Week 5, History of revival in America',
        text: "Like Wigglesworth's morning communion, it treats prayer as a daily rhythm rather than a crisis measure.",
      },
    ],
  },
  {
    id: 'table',
    name: 'The Lord’s table',
    answer:
      'They thanked the Father for the cup, then the bread, and asked Him to gather His church from the ends of the earth. They met every Lord’s Day, and anyone in a quarrel made peace first.',
    say: [
      {
        c: 9,
        v: 4,
        t: 'so let Thy Church be gathered together from the ends of the earth into Thy kingdom',
      },
      {
        c: 14,
        v: 2,
        t: 'until they be reconciled',
      },
    ],
    where: [
      [9, 2],
      [9, 3],
      [9, 4],
      [9, 5],
      [10, 2],
      [10, 6],
      [14, 1],
      [14, 2],
    ],
    research: [
      {
        from: 'Week 5, History of revival in America',
        text: 'The Didache, from the late first or early second century, tells believers that no one "at variance with his fellow" should join the Lord\'s Day gathering "until they be reconciled."',
      },
    ],
    differ:
      'Was this the Lord’s Supper, a shared meal, or both? “After ye are filled” (10.1) suggests a meal. Riddle thinks the Supper was still joined to the love feast here, and takes that as a sign of an early date.',
  },
  {
    id: 'prophets',
    name: 'Testing prophets',
    answer:
      'Watch how he lives. A prophet who asks for money for himself, or does not do what he teaches, is false. A true one holds “the ways of the Lord.”',
    say: [
      {
        c: 11,
        v: 8,
        t: 'from their ways shall the false prophet and the prophet be known',
      },
      {
        c: 11,
        v: 6,
        t: 'if he ask money, he is a false prophet',
      },
      {
        c: 11,
        v: 10,
        t: 'if he do not what he teacheth, is a false prophet',
      },
    ],
    where: [
      [11, 2],
      [11, 6],
      [11, 7],
      [11, 8],
      [11, 10],
      [11, 11],
      [12, 5],
      [13, 1],
    ],
    research: [
      {
        from: 'Research, Early church gifts and revival',
        text: 'The Didache (late 1st–early 2nd century) assumes travelling prophets who speak "in the Spirit" and tells churches how to receive and test them.',
      },
      {
        from: 'Week 6, Keys of the Kingdom',
        text: 'Early believers tested spiritual claims by the life behind them, as 1 John 4:1 asks.',
      },
    ],
    differ:
      'Verse 7 says not to “try” a prophet speaking in the Spirit, yet verse 8 says to know him by his ways. One way to hold them together is that the life is tested, not the utterance. Christians also differ on whether prophecy continues today. This chapter shows that its writer expected prophets; it cannot settle that question alone.',
    bible: [
      ['1 John', 4, '1'],
      ['1 Corinthians', 14, '29'],
      ['1 Thessalonians', 5, '19-21'],
    ],
  },
  {
    id: 'leaders',
    name: 'Leaders and correction',
    answer:
      'The church chose its own bishops and deacons: meek, truthful, proved, and not lovers of money. Correction was to be given in peace, not anger.',
    say: [
      {
        c: 15,
        v: 1,
        t: 'men meek, and not lovers of money, and truthful and proved',
      },
      {
        c: 15,
        v: 3,
        t: 'reprove one another, not in anger, but in peace',
      },
    ],
    where: [
      [4, 3],
      [15, 1],
      [15, 2],
      [15, 3],
    ],
    research: [
      {
        from: 'Week 6, Keys of the Kingdom',
        text: 'It is an early use of the discipline side of the keys.',
        about: 'On reproof in 15.3, beside Matthew 18:15–17 and the keys of the kingdom:',
      },
    ],
    differ:
      'Traditions differ over how church offices developed. Riddle notes that this chapter does not separate bishops from elders, though Ignatius (early 2nd century) does, and that “appoint” here means the people chose.',
  },
  {
    id: 'coming',
    name: 'The Lord’s coming',
    answer:
      'With a call to stay awake. False prophets increase, a “world-deceiver” appears, and then the world sees the Lord coming on the clouds.',
    say: [
      {
        c: 16,
        v: 1,
        t: 'be ye ready, for ye know not the hour in which our Lord cometh',
      },
      {
        c: 16,
        v: 8,
        t: 'Then shall the world see the Lord coming upon the clouds of heaven',
      },
    ],
    where: [
      [16, 1],
      [16, 3],
      [16, 4],
      [16, 6],
      [16, 7],
      [16, 8],
    ],
    research: [
      {
        from: 'Research, Enoch and the early fathers',
        text: 'The best classification is shared earlier biblical tradition, not direct or conceptual dependence on Enoch.',
        about: 'On “all His saints with Him” (16.7), which Riddle traces to Zechariah 14:5:',
      },
    ],
    differ:
      'The first sign, an “out-spreading in heaven” (16.6), is a rare word. Riddle lists three readings: heaven opening, a cross spread in the sky, or the saints rising to meet the Lord. He finds no objection to “opening”.',
  },
];

/** "Start here": who wrote it and when. Every date is sourced, and estimates say "about". */
export const INTRO = {
  title: 'What is the Didache, and when?',
  lead: 'The Didache, or “Teaching,” is a short church manual from the late 1st or early 2nd century. Nobody knows who wrote it. It shows how one early community taught new believers, baptized, prayed, and shared the Lord’s meal.',
  chain: [
    ['Jesus', 'crucified and raised, about AD 30–33'],
    ['The apostles', 'preach, and teach the new churches'],
    ['An unknown writer', 'gathers the teaching, about 100'],
    ['New believers', 'learn the two ways, then are baptized (7.1)'],
  ],
  times: [
    ['About 30–33', 'Jesus is crucified and raised.'],
    ['About 30–100', 'The apostles preach, and the New Testament is written.'],
    [
      'About 100',
      'The Didache takes shape, some 70 years after the resurrection. Most scholars say the 1st century; some say as late as 150.',
    ],
    ['Early 300s', 'Eusebius lists it among books that are not accepted as Scripture.'],
    ['367', 'Athanasius leaves it out of the canon, but names it as reading for newcomers.'],
    ['1056', 'A scribe copies the Greek manuscript that preserves the whole text.'],
    ['1873', 'Philotheos Bryennios finds that manuscript in Constantinople.'],
    ['1883', 'He publishes it, and the world can read it again.'],
  ],
  contents: [
    ['The two ways', 'Chapters 1 to 6. The way of life and the way of death.'],
    ['Worship', 'Chapters 7 to 10. Baptism, fasting, prayer, and the thanksgiving meal.'],
    [
      'Church life',
      'Chapters 11 to 15. Testing teachers and prophets, the Lord’s day, and choosing leaders.',
    ],
    ['The last days', 'Chapter 16. Watch, and be ready for the Lord’s coming.'],
  ],
  quotes: [
    {
      text: 'and the so-called Teachings of the Apostles',
      from: 'Eusebius, Church History III.25.4 (early 4th century), among the rejected writings',
    },
    {
      text: 'and that which is called the Teaching of the Apostles, and the Shepherd.',
      from: 'Athanasius, Festal Letter 39.7 (367), on books outside the canon that are still read',
    },
  ],
  care: 'The dates marked “about” are estimates. The name speaks of the apostles, but we do not know that any apostle wrote it. Where it was written is uncertain; many suggest Syria. It is an early Christian writing, not Scripture.',
  sources:
    'Sources: Didache 1–16; Eusebius, Church History III.25.4; Athanasius, Festal Letter 39; Wikipedia, “Didache”, for the date, place, manuscript (1056), discovery (1873), and publication (1883).',
} as const;
