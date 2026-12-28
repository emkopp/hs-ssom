// The Didache in the English of M. B. Riddle, Ante-Nicene Fathers, volume 7 (1886), with
// his titles and numbered notes. Public domain. Do not reword it: a test holds its checksum.
// A correction against the printed volume changes that checksum on purpose.

/** A Bible reference in a note. */
export interface BibleRef {
  /** The words shown. */
  t: string;
  /** The book. */
  b: string;
  /** The chapter. */
  c: number;
  /** The verses, such as "15, 19". */
  v: string;
  /** The last chapter, when the reference runs over several. */
  e?: number;
  /** "named" when the note opens with it. */
  k: 'named' | 'compare';
}

export type NotePart = string | BibleRef;

export interface Verse {
  n: number;
  text: string;
  /** Where each note number stands: a position in the text, and the number. */
  marks: readonly (readonly [position: number, note: number])[];
}

export interface Chapter {
  n: number;
  /** Riddle's title. */
  title: string;
  verses: readonly Verse[];
  /** By number. One that no verse marks is a note on the chapter as a whole. */
  notes: Readonly<Record<string, readonly NotePart[]>>;
}

export const CHAPTERS: readonly Chapter[] = [
  {
    n: 1,
    title: 'The Two Ways; The First Commandment',
    verses: [
      {
        n: 1,
        text: 'There are two ways, one of life and one of death; but a great difference between the two ways.',
        marks: [
          [19, 1],
          [49, 2],
        ],
      },
      {
        n: 2,
        text: 'The way of life, then, is this: First, thou shalt love God who made thee; second, thy neighbour as thyself; and all things whatsoever thou wouldst should not occur to thee, thou also to another do not do.',
        marks: [
          [58, 3],
          [107, 4],
          [204, 5],
        ],
      },
      {
        n: 3,
        text: 'And of these sayings the teaching is this: Bless them that curse you, and pray for your enemies, and fast for them that persecute you. For what thank is there, if ye love them that love you? Do not also the Gentiles do the same? But do ye love them that hate you; and ye shall not have an enemy.',
        marks: [
          [20, 6],
          [134, 7],
          [228, 8],
          [295, 9],
        ],
      },
      {
        n: 4,
        text: 'Abstain thou from fleshly and worldly lusts. If one give thee a blow upon thy right cheek, turn to him the other also; and thou shalt be perfect. If one impress thee for one mile, go with him two. If one take away thy cloak, give him also thy coat. If one take from thee thine own, ask it not back, for indeed thou art not able.',
        marks: [
          [44, 10],
          [118, 11],
          [196, 12],
          [248, 13],
          [298, 14],
        ],
      },
      {
        n: 5,
        text: 'Give to every one that asketh thee, and ask it not back; for the Father willeth that to all should be given of our own blessings (free gifts). Happy is he that giveth according to the commandment; for he is guiltless. Woe to him that receiveth; for if one having need receiveth, he is guiltless; but he that receiveth not having need, shall pay the penalty, why he received and for what, and, coming into straits (confinement), he shall be examined concerning the things which he hath done, and he shall not escape thence until he pay back the last farthing.',
        marks: [
          [56, 15],
          [142, 16],
          [427, 17],
          [558, 18],
        ],
      },
      {
        n: 6,
        text: 'But also now concerning this, it hath been said, Let thine alms sweat in thy hands, until thou know to whom thou shouldst give.',
        marks: [[69, 19]],
      },
    ],
    notes: {
      '1': [
        'This phrase connects the book with the Duæ Viæ; see Introductory Notice. Barnabas has “light” and “darkness” for “life” and “death.”',
      ],
      '2': [
        {
          t: 'Deut. xxx. 15, 19',
          b: 'Deuteronomy',
          c: 30,
          v: '15, 19',
          k: 'named',
        },
        '; ',
        {
          t: 'Jer. xxi. 8',
          b: 'Jeremiah',
          c: 21,
          v: '8',
          k: 'named',
        },
        '; ',
        {
          t: 'Matt. vii. 13, 14',
          b: 'Matthew',
          c: 7,
          v: '13, 14',
          k: 'named',
        },
      ],
      '3': [
        'Comp. ',
        {
          t: 'Deut. vi. 5',
          b: 'Deuteronomy',
          c: 6,
          v: '5',
          k: 'compare',
        },
        ', which is fully cited in Apostolic Constitutions, vii. 2, though the verb here is more exactly cited from LXX.',
      ],
      '4': [
        {
          t: 'Lev. xix. 18',
          b: 'Leviticus',
          c: 19,
          v: '18',
          k: 'named',
        },
        '; ',
        {
          t: 'Matt. xxii. 37, 39',
          b: 'Matthew',
          c: 22,
          v: '37, 39',
          k: 'named',
        },
        '. Comp. ',
        {
          t: 'Mark xii. 30, 31',
          b: 'Mark',
          c: 12,
          v: '30, 31',
          k: 'compare',
        },
      ],
      '5': [
        'Comp. ',
        {
          t: 'Tobit iv. 15',
          b: 'Tobit',
          c: 4,
          v: '15',
          k: 'compare',
        },
        '; and ',
        {
          t: 'Matt. vii. 12',
          b: 'Matthew',
          c: 7,
          v: '12',
          k: 'compare',
        },
        '; ',
        {
          t: 'Luke vi. 31',
          b: 'Luke',
          c: 6,
          v: '31',
          k: 'compare',
        },
      ],
      '6': ['These Old-Testament commands are thus taught by the Lord.'],
      '7': [
        {
          t: 'Matt. v. 44',
          b: 'Matthew',
          c: 5,
          v: '44',
          k: 'named',
        },
        '. But the last clause is added, and is of unknown origin; not found in Apostolic Constitutions',
      ],
      '8': [
        {
          t: 'Matt. v. 46, 47',
          b: 'Matthew',
          c: 5,
          v: '46, 47',
          k: 'named',
        },
        '; ',
        {
          t: 'Luke vi. 32',
          b: 'Luke',
          c: 6,
          v: '32',
          k: 'named',
        },
        '. The two passages are combined.',
      ],
      '9': [
        'So Apostolic Constitutions. Comp. ',
        {
          t: '1 Pet. iii. 13',
          b: '1 Peter',
          c: 3,
          v: '13',
          k: 'compare',
        },
      ],
      '10': [
        {
          t: '1 Pet. ii. 11',
          b: '1 Peter',
          c: 2,
          v: '11',
          k: 'named',
        },
        '. The Codex has σωματικῶν, “bodily;” but editors correct to κοσμικῶν',
      ],
      '11': [
        {
          t: 'Matt. v. 39',
          b: 'Matthew',
          c: 5,
          v: '39',
          k: 'named',
        },
        '; ',
        {
          t: 'Luke vi. 29',
          b: 'Luke',
          c: 6,
          v: '29',
          k: 'named',
        },
        '.',
      ],
      '12': [
        {
          t: 'Matt. v. 41',
          b: 'Matthew',
          c: 5,
          v: '41',
          k: 'named',
        },
      ],
      '13': [
        {
          t: 'Matt. v. 40',
          b: 'Matthew',
          c: 5,
          v: '40',
          k: 'named',
        },
        '; ',
        {
          t: 'Luke vi. 29',
          b: 'Luke',
          c: 6,
          v: '29',
          k: 'named',
        },
      ],
      '14': [
        {
          t: 'Luke vi. 30',
          b: 'Luke',
          c: 6,
          v: '30',
          k: 'named',
        },
        '. The last clause is a peculiar addition: “art not able,” since thou art a Christian; otherwise it is a commonplace observation.',
      ],
      '15': [
        {
          t: 'Luke vi. 30',
          b: 'Luke',
          c: 6,
          v: '30',
          k: 'named',
        },
        '. The rest of the sentence is explained by the parallel passage in Apostolic Constitutions, which cites ',
        {
          t: 'Matt. v. 45',
          b: 'Matthew',
          c: 5,
          v: '45',
          k: 'compare',
        },
        '.',
      ],
      '16': [
        'Bryennios finds a parallel (or citation) in Hermas, Commandment Second, p. 20, vol. i. Ante-Nicene Fathers. The remainder of this chapter has no parallel in Apostolic Constitutions.',
      ],
      '17': ['Gr. ἐν συνοχῇ. Probably = imprisonment; see next clause.'],
      '18': [
        {
          t: 'Matt. v. 26',
          b: 'Matthew',
          c: 5,
          v: '26',
          k: 'named',
        },
        '.',
      ],
      '19': [
        'Codex: ιδροτάτω, which in this connection is unintelligible. Bryennios corrects into ιδροσάτω, rendered as above. There are various other conjectural emendations. The verse probably forbids indiscriminate charity, pointing to an early abuse of Christian liberality.',
      ],
    },
  },
  {
    n: 2,
    title: 'The Second Commandment: Gross Sin Forbidden',
    verses: [
      {
        n: 1,
        text: 'And the second commandment of the Teaching;',
        marks: [],
      },
      {
        n: 2,
        text: 'Thou shalt not commit murder, thou shalt not commit adultery, thou shalt not commit pæderasty, thou shalt not commit fornication, thou shalt not steal, thou shalt not practice magic, thou shalt not practice witchcraft, thou shalt not murder a child by abortion nor kill that which is begotten. Thou shalt not covet the things of thy neighbour,',
        marks: [
          [61, 2],
          [94, 3],
          [151, 4],
          [293, 5],
          [343, 6],
        ],
      },
      {
        n: 3,
        text: 'thou shalt not forswear thyself, thou shalt not bear false witness, thou shalt not speak evil, thou shalt bear no grudge.',
        marks: [
          [32, 7],
          [67, 8],
          [121, 9],
        ],
      },
      {
        n: 4,
        text: 'Thou shalt not be double-minded nor double-tongued; for to be double-tongued is a snare of death.',
        marks: [[97, 10]],
      },
      {
        n: 5,
        text: 'Thy speech shall not be false, nor empty, but fulfilled by deed.',
        marks: [[64, 11]],
      },
      {
        n: 6,
        text: 'Thou shalt not be covetous, nor rapacious, nor a hypocrite, nor evil disposed, nor haughty. Thou shalt not take evil counsel against thy neighbour.',
        marks: [[147, 12]],
      },
      {
        n: 7,
        text: 'Thou shalt not hate any man; but some thou shalt reprove, and concerning some thou shalt pray, and some thou shalt love more than thy own life.',
        marks: [
          [57, 13],
          [143, 14],
        ],
      },
    ],
    notes: {
      '1': [
        'The chapter, except this opening sentence and part of verse 7, is found in Apostolic Constitutions, vii. 2–5; but the precepts are separated and enlarged upon.',
      ],
      '2': [
        {
          t: 'Ex. xx. 13, 14',
          b: 'Exodus',
          c: 20,
          v: '13, 14',
          k: 'named',
        },
        '.',
      ],
      '3': ['Or, “corrupt boys,” as in the version of Apostolic Constitutions.'],
      '4': [
        {
          t: 'Ex. xx. 15',
          b: 'Exodus',
          c: 20,
          v: '15',
          k: 'named',
        },
        '.',
      ],
      '5': [
        'Comp. ',
        {
          t: 'Ex. xxi. 22, 23',
          b: 'Exodus',
          c: 21,
          v: '22, 23',
          k: 'compare',
        },
        '. The Codex reads γεννηθέντα, which Schaff renders “the new-born child.” Bryennios substitutes γεννηθέν, which is accepted by most editors, and rendered as above.',
      ],
      '6': [
        {
          t: 'Ex. xx. 17',
          b: 'Exodus',
          c: 20,
          v: '17',
          k: 'named',
        },
        '.',
      ],
      '7': [
        {
          t: 'Matt. v. 34',
          b: 'Matthew',
          c: 5,
          v: '34',
          k: 'named',
        },
        '.',
      ],
      '8': [
        {
          t: 'Ex. xx. 16',
          b: 'Exodus',
          c: 20,
          v: '16',
          k: 'named',
        },
        '.',
      ],
      '9': [
        'Rendered “nor shalt thou be mindful of injuries” in version of Apostolic Constitutions.',
      ],
      '10': ['So Barnabas, xix.'],
      '11': ['Verse 5, except the first clause, occurs only here.'],
      '12': ['Latter half of verse 6 in Barnabas, xix.'],
      '13': [
        {
          t: 'Lev. xix. 17',
          b: 'Leviticus',
          c: 19,
          v: '17',
          k: 'named',
        },
        '; Apostolic Constitutions.',
      ],
      '14': [
        'Or, “soul.” The last part of the clause is found in Barnabas; but “and concerning some…pray, and some” has no parallel. An interesting verse in its literary history.',
      ],
    },
  },
  {
    n: 3,
    title: 'Other Sins Forbidden',
    verses: [
      {
        n: 1,
        text: 'My child, flee from every evil thing, and from every likeness of it.',
        marks: [[9, 2]],
      },
      {
        n: 2,
        text: 'Be not prone to anger, for anger leadeth the way to murder; neither jealous, nor quarrelsome, nor of hot temper; for out of all these murders are engendered.',
        marks: [],
      },
      {
        n: 3,
        text: 'My child, be not a lustful one; for lust leadeth the way to fornication; neither a filthy talker, nor of lofty eye; for out of all these adulteries are engendered.',
        marks: [],
      },
      {
        n: 4,
        text: 'My child, be not an observer of omens, since it leadeth the way to idolatry; neither an enchanter, nor an astrologer, nor a purifier, nor be willing to took [look] at these things; for out of all these idolatry is engendered.',
        marks: [],
      },
      {
        n: 5,
        text: 'My child, be not a liar, since a lie leadeth the way to theft; neither money-loving, nor vainglorious, for out of all these thefts are engendered.',
        marks: [],
      },
      {
        n: 6,
        text: 'My child, be not a murmurer, since it leadeth the way to blasphemy; neither self-willed nor evil-minded, for out of all these blasphemies are engendered.',
        marks: [],
      },
      {
        n: 7,
        text: 'But be thou meek, since the meek shall inherit the earth.',
        marks: [[57, 3]],
      },
      {
        n: 8,
        text: 'Be long-suffering and pitiful and guileless and gentle and good and always trembling at the words which thou hast heard.',
        marks: [[120, 4]],
      },
      {
        n: 9,
        text: 'Thou shalt not exalt thyself, nor give over-confidence to thy soul. Thy soul shall not be joined with lofty ones, but with just and lowly ones shall it have its intercourse.',
        marks: [[29, 5]],
      },
      {
        n: 10,
        text: 'The workings that befall thee receive as good, knowing that apart from God nothing cometh to pass.',
        marks: [[98, 6]],
      },
    ],
    notes: {
      '1': [
        'About one-half of the matter of this chapter is to be found, in well-nigh the same order, scattered through Apostolic Constitutions, vii. 6 –8. The precepts are aimed at minor sins, and require no particular comment. This chapter has the largest number of Greek words not found in the New Testament.',
      ],
      '2': ['The address “my child” does not occur in the parallel passages.'],
      '3': [
        {
          t: 'Matt. v. 5',
          b: 'Matthew',
          c: 5,
          v: '5',
          k: 'named',
        },
        '.',
      ],
      '4': [
        {
          t: 'Isa. lxvi. 2, 5',
          b: 'Isaiah',
          c: 66,
          v: '2, 5',
          k: 'named',
        },
        '; Apostolic Constitutions, vii. 8.',
      ],
      '5': [
        'Comp. ',
        {
          t: 'Luke xviii. 14',
          b: 'Luke',
          c: 18,
          v: '14',
          k: 'compare',
        },
        '.',
      ],
      '6': [
        {
          t: 'Ecclus. ii. 4',
          b: 'Sirach',
          c: 2,
          v: '4',
          k: 'named',
        },
        '. So Bryennios. Comp. last part of Apostolic Constitutions vii. 8.',
      ],
    },
  },
  {
    n: 4,
    title: 'Various Precepts',
    verses: [
      {
        n: 1,
        text: 'My child, him that speaketh to thee the word of God remember night and day; and thou shalt honour him as the Lord; for in the place whence lordly rule is uttered, there is the Lord.',
        marks: [
          [114, 2],
          [162, 3],
        ],
      },
      {
        n: 2,
        text: 'And thou shalt seek out day by day the faces of the saints, in order that thou mayest rest upon their words.',
        marks: [[95, 4]],
      },
      {
        n: 3,
        text: 'Thou shalt not long for division, but shalt bring those who contend to peace. Thou shalt judge righteously, thou shalt not respect persons in reproving for transgressions.',
        marks: [[23, 5]],
      },
      {
        n: 4,
        text: 'Thou shalt not be undecided whether it shall be or no.',
        marks: [[54, 6]],
      },
      {
        n: 5,
        text: 'Be not a stretcher forth of the hands to receive and a drawer of them back to give.',
        marks: [[83, 7]],
      },
      {
        n: 6,
        text: 'If thou hast aught, through thy hands thou shalt give ransom for thy sins.',
        marks: [[74, 8]],
      },
      {
        n: 7,
        text: 'Thou shalt not hesitate to give, nor murmur when thou givest; for thou shalt know who is the good repayer of the hire.',
        marks: [],
      },
      {
        n: 8,
        text: 'Thou shalt not turn away from him that is in want, but thou shalt share all things with thy brother, and shalt not say that they are thine own; for if ye are partakers in that which is immortal, how much more in things which are mortal?',
        marks: [[236, 9]],
      },
      {
        n: 9,
        text: 'Thou shalt not remove thy hand from thy son or from thy daughter, but from their youth shalt teach them the fear of God.',
        marks: [[120, 10]],
      },
      {
        n: 10,
        text: 'Thou shalt not enjoin aught in thy bitterness upon thy bondman or maidservant, who hope in the same God, lest ever they shall fear not God who is over both; for he cometh not to call according to the outward appearance, but unto them whom the Spirit hath prepared.',
        marks: [[156, 11]],
      },
      {
        n: 11,
        text: 'And ye bondmen shall be subject to your masters as to a type of God, in modesty and fear.',
        marks: [
          [39, 12],
          [89, 13],
        ],
      },
      {
        n: 12,
        text: 'Thou shalt hate all hypocrisy and everything which is not pleasing to the Lord.',
        marks: [],
      },
      {
        n: 13,
        text: 'Do thou in no wise forsake the commandments of the Lord; but thou shalt keep what thou hast received, neither adding thereto nor taking away therefrom.',
        marks: [[151, 14]],
      },
      {
        n: 14,
        text: 'In the church thou shalt acknowledge thy transgressions, and thou shalt not come near for thy prayer with an evil conscience. This is the way of life.',
        marks: [
          [13, 15],
          [100, 16],
          [125, 17],
          [150, 18],
        ],
      },
    ],
    notes: {
      '1': [
        'This chapter, with the exception of a few clauses and words, is found in Apostolic Constitutions, vii. 9–17. There are verbal variations, but the order is exact. In Barnabas not so much of the matter is found. There is, however, even greater verbal agreement in many cases, though the order is quite different. Two important clauses (verses 8, 14) find an exact parallel only in Barnabas. One phrase is peculiar to the Teaching; see ver. 14.',
      ],
      '2': [
        'Comp. ',
        {
          t: 'Heb. xiii. 7',
          b: 'Hebrews',
          c: 13,
          v: '7',
          k: 'compare',
        },
        '. In Apostolic Constitutions there is a transposition of words.',
      ],
      '3': [
        'Schaff: “The Lordship is spoken of.” Apostolic Constitutions, “where the doctrine concerning God is,” etc.',
      ],
      '4': ['Or, “acquiesce in” (Apostolic Constitutions).'],
      '5': [
        'Some read ποιήσεις, “make,” as in Apostolic Constitutions and Barnabas, instead of ποθήσεις, Codex.',
      ],
      '6': [
        'Comp. ',
        {
          t: 'Ecclus. i. 28',
          b: 'Sirach',
          c: 1,
          v: '28',
          k: 'compare',
        },
        '. The verse occurs in Barnabas; and in Apostolic Constitutions “in thy prayer” is inserted, which is probably the sense here.',
      ],
      '7': [
        {
          t: 'Ecclus. iv. 31',
          b: 'Sirach',
          c: 4,
          v: '31',
          k: 'named',
        },
        '. The Greek word συσπῶν occurs here and in Barnabas, but not in Apostolic Constitutions.',
      ],
      '8': [
        'Apostolic Constitutions adds, in explanation, ',
        {
          t: 'Prov. xvi. 6',
          b: 'Proverbs',
          c: 16,
          v: '6',
          k: 'compare',
        },
        '.',
      ],
      '9': [
        'Comp. ',
        {
          t: 'Acts iv. 32',
          b: 'Acts',
          c: 4,
          v: '32',
          k: 'compare',
        },
        '; ',
        {
          t: 'Rom. xv. 27',
          b: 'Romans',
          c: 15,
          v: '27',
          k: 'compare',
        },
        '. The latter half of the verse is in Barnabas (not in Apostolic Constitutions), but with the substitution of “incorruptible” and “corruptible.”',
      ],
      '10': [
        'Comp. ',
        {
          t: 'Eph. vi. 4',
          b: 'Ephesians',
          c: 6,
          v: '4',
          k: 'compare',
        },
        '.',
      ],
      '11': [
        'Comp. ',
        {
          t: 'Eph. vi. 9',
          b: 'Ephesians',
          c: 6,
          v: '9',
          k: 'compare',
        },
        '; ',
        {
          t: 'Col. iv. 1',
          b: 'Colossians',
          c: 4,
          v: '1',
          k: 'compare',
        },
        '.',
      ],
      '12': ['Codex reads “our;” editors correct to “your. ”'],
      '13': [
        'Comp. ',
        {
          t: 'Eph. vi. 5',
          b: 'Ephesians',
          c: 6,
          v: '5',
          k: 'compare',
        },
        '; ',
        {
          t: 'Col. iii. 22',
          b: 'Colossians',
          c: 3,
          v: '22',
          k: 'compare',
        },
        '.',
      ],
      '14': [
        {
          t: 'Deut. xii. 32',
          b: 'Deuteronomy',
          c: 12,
          v: '32',
          k: 'named',
        },
        '.',
      ],
      '15': [
        '“In the congregation;” i.e., assembly of believers. This phrase is omitted in both Barnabas and Apostolic Constitutions. Comp. ',
        {
          t: 'Jas. v. 16',
          b: 'James',
          c: 5,
          v: '16',
          k: 'compare',
        },
        '.',
      ],
      '16': ['Or, “to thy place of prayer” (Schaff).'],
      '17': ['So Barnabas; but Apostolic Constitutions, “in the day of thy bitterness.”'],
      '18': [
        'So Apostolic Constitutions; but Barnabas, “the way of light.” See note on chap. i. 1.',
      ],
    },
  },
  {
    n: 5,
    title: 'The Way of Death',
    verses: [
      {
        n: 1,
        text: 'And the way of death is this: First of all it is evil and full of curse: murders, adulteries, lusts, fornications, thefts, idolatries, magic arts, witchcrafts, rapines, false witnessings, hypocrisies, double-heartedness, deceit, haughtiness, depravity, self-will, greediness, filthy talking, jealousy, over-confidence, loftiness, boastfulness;',
        marks: [
          [20, 2],
          [72, 3],
          [81, 4],
        ],
      },
      {
        n: 2,
        text: 'persecutors of the good, hating truth, loving a lie, not knowing a reward for righteousness, not cleaving to good nor to righteous judgment, watching not for that which is good, but for that which is evil; from whom meekness and endurance are far, loving vanities, pursuing requital, not pitying a poor man, not labouring for the afflicted, not knowing Him that made them, murderers of children, destroyers of the handiwork of God, turning away from him that is in want, afflicting him that is distressed, advocates of the rich, lawless judges of the poor, utter sinners. Be delivered, children, from all these.',
        marks: [
          [24, 5],
          [105, 6],
          [571, 7],
          [611, 8],
        ],
      },
    ],
    notes: {
      '1': [
        'This chapter finds nearly exact parallels in Barnabas, xx., and Apostolic Constitutions, vii. 18, but with curious variations.',
      ],
      '2': ['Barnabas has “darkness,” but afterwards “way of eternal death.”'],
      '3': ['Not in Apostolic Constitutions, and no exact parallel in Barnabas.'],
      '4': [
        'Of the twenty-two sins named in this verse, Barnabas gives fourteen, in differing order, and in the singular; Apostolic Constitutions gives all but one (υψος, “loftiness” “haughtiness”), in the same order, and with the same change from plural to singular.',
      ],
      '5': ['This verse appears almost word for word in Barnabas, with two additional clauses.'],
      '6': [
        'The Apostolic Constitutions give a parallel from this point; verbally exact from the phrase, “not for that which is good.”',
      ],
      '7': [
        'The word πανθαμαρτητοι occurs only here, and in the parallel passage in Barnabas (rendered in this edition “who are in every respect transgressors,” vol. i. p. 149), and in Apostolic Constitutions (rendered “full of sin”). A similar term occurs in the recently recovered portion of 2 Clement, xviii., where Bishop Lightfoot renders, as above, “an utter sinner.”',
      ],
      '8': [
        'Found verbatim in Apostolic Constitutions, not in Barnabas: with the latter there is no further parallel, except a few phrases in chap. xvi. 2, 3 (which see).',
      ],
    },
  },
  {
    n: 6,
    title: 'Against False Teachers, and Food Offered to Idols',
    verses: [
      {
        n: 1,
        text: 'See that no one cause thee to err from this way of the Teaching, since apart from God it teacheth thee.',
        marks: [[33, 2]],
      },
      {
        n: 2,
        text: 'For if thou art able to bear all the yoke of the Lord, thou wilt be perfect; but if thou art not able, what thou art able that do.',
        marks: [[41, 3]],
      },
      {
        n: 3,
        text: 'And concerning food, bear what thou art able; but against that which is sacrificed to idols be exceedingly on thy guard; for it is the service of dead gods.',
        marks: [
          [20, 4],
          [91, 5],
          [156, 6],
        ],
      },
    ],
    notes: {
      '1': [
        'Of this chapter, two phrases and one entire clause are found in Apostolic Constitutions, vii. 19–21.',
      ],
      '2': [
        'Comp. ',
        {
          t: 'Matt. xxiv . 4',
          b: 'Matthew',
          c: 24,
          v: '4',
          k: 'compare',
        },
        ' (Greek); Revised Version, “lead you astray:” Apostolic Constitutions, vii. 19.',
      ],
      '3': [
        'Or, “the whole yoke.” Those who accept the Jewish-Christian authorship refer this to the ceremonial law. It seems quite as likely to mean ascetic regulations. Of these there are many traces, even in the New-Testament churches.',
      ],
      '4': [
        'Apostolic Constitutions, vii. 20, begins with a similar phrase, but is explicitly against asceticism in this respect. The precepts here do not indicate any such spirit as that opposed by Paul.',
      ],
      '5': [
        'Comp. ',
        {
          t: 'Acts xv. 20, 29',
          b: 'Acts',
          c: 15,
          v: '20, 29',
          k: 'compare',
        },
        '; ',
        {
          t: '1 Cor. viii. 4',
          b: '1 Corinthians',
          c: 8,
          v: '4',
          k: 'compare',
        },
        ', etc., ',
        {
          t: 'x. 18',
          b: '1 Corinthians',
          c: 10,
          v: '18',
          k: 'compare',
        },
        ', etc. (',
        {
          t: 'Rom. xiv. 20',
          b: 'Romans',
          c: 14,
          v: '20',
          k: 'compare',
        },
        ' refers to ascetic abstinence.) This prohibition had a necessary permanence; comp. Apostolic Constitutions, vii. 21.',
      ],
      '6': [
        'Comp. the same phrase in 2 Clement, iii. This chapter closes the first part of the Teaching, that supposed to be intended for catechumens. The absence of doctrinal statement does not necessarily prove the existence of a circle of Gentile Christians where the Pauline theology was unknown. If such a circle existed, emphasizing the ethical side of Christianity to the exclusion of its doctrinal basis, it disappeared very soon. From the nature of the case, that kind of Christianity is intellectually weak and necessarily short-lived.',
      ],
    },
  },
  {
    n: 7,
    title: 'Concerning Baptism',
    verses: [
      {
        n: 1,
        text: 'And concerning baptism, thus baptize ye: Having first said all these things, baptize into the name of the Father, and of the Son, and of the Holy Spirit, in living water.',
        marks: [
          [23, 1],
          [40, 2],
          [153, 3],
          [170, 4],
        ],
      },
      {
        n: 2,
        text: 'But if thou have not living water, baptize into other water; and if thou canst not in cold, in warm.',
        marks: [],
      },
      {
        n: 3,
        text: 'But if thou have not either, pour out water thrice upon the head into the name of Father and Son and Holy Spirit.',
        marks: [[50, 5]],
      },
      {
        n: 4,
        text: 'But before the baptism let the baptizer fast, and the baptized, and whatever others can; but thou shalt order the baptized to fast one or two days before.',
        marks: [[154, 6]],
      },
    ],
    notes: {
      '1': [
        'Verse 1 is found, well-nigh entire, in Apostolic Constitutions vii. 22, but besides this only a few words of verses 2 and 4. The chapter has naturally called out much discussion as to the mode of baptism.',
      ],
      '2': ['[Elucidation I.]'],
      '3': [
        {
          t: 'Matt. xxviii. 19',
          b: 'Matthew',
          c: 28,
          v: '19',
          k: 'named',
        },
        '.',
      ],
      '4': ['Probably running water.'],
      '5': [
        'The previous verses point to immersion; this permits pouring in certain cases, which indicates that this mode was not unknown. The trine application of the water, and its being poured on the head, are both significant.',
      ],
      '6': [
        'The fasting of the baptized is enjoined in Apostolic Constitutions, but that of the baptizer (and others) is peculiar to this document.',
      ],
    },
  },
  {
    n: 8,
    title: 'Concerning Fasting and Prayer (the Lord’s Prayer)',
    verses: [
      {
        n: 1,
        text: 'But let not your fasts be with the hypocrites; for they fast on the second and fifth day of the week; but do ye fast on the fourth day and the Preparation (Friday).',
        marks: [
          [46, 2],
          [164, 3],
        ],
      },
      {
        n: 2,
        text: 'Neither pray as the hypocrites; but as the Lord commanded in His Gospel, thus pray: Our Father who art in heaven, hallowed be Thy name. Thy kingdom come. Thy will be done, as in heaven, so on earth. Give us to-day our daily (needful) bread, and forgive us our debt as we also forgive our debtors. And bring us not into temptation, but deliver us from the evil one (or, evil); for Thine is the power and the glory for ever.',
        marks: [
          [72, 4],
          [240, 5],
          [422, 6],
        ],
      },
      {
        n: 3,
        text: 'Thrice in the day thus pray.',
        marks: [[28, 7]],
      },
    ],
    notes: {
      '1': ['The entire chapter is found almost verbatim in Apostolic Constitutions, vii. 23, 24.'],
      '2': [
        'Comp. ',
        {
          t: 'Matt. vi. 16',
          b: 'Matthew',
          c: 6,
          v: '16',
          k: 'compare',
        },
        '.',
      ],
      '3': [
        'The reasons for fasting on Wednesday and Friday are given in Apostolic Constitutions (the days of betrayal and of burial). Monday and Thursday were the Jewish fast-days. The word “Preparation” (day before the Jewish sabbath) occurs in ',
        {
          t: 'Matt. xxvii. 62',
          b: 'Matthew',
          c: 27,
          v: '62',
          k: 'compare',
        },
        ', etc., and for some time retained a place in Christian literature.',
      ],
      '4': [
        {
          t: 'Matt. vi. 5, 9–13',
          b: 'Matthew',
          c: 6,
          v: '5, 9-13',
          k: 'named',
        },
        '. This form of the Lord’s Prayer is evidently cited from Matthew, not from Luke. The textual variations are slight. The citation is of importance as proving that the writer used this Gospel, and that the liturgical use of the Lord’s Prayer was common.',
      ],
      '5': [
        'On this phrase, comp. Revised Version, ',
        {
          t: 'Matt. vi. 11',
          b: 'Matthew',
          c: 6,
          v: '11',
          k: 'compare',
        },
        '; ',
        {
          t: 'Luke xi. 3',
          b: 'Luke',
          c: 11,
          v: '3',
          k: 'compare',
        },
        ' (text, margin, and American appendix).',
      ],
      '6': [
        'The variation in the form of the doxology confirms the judgment of textual criticism, which omits it in ',
        {
          t: 'Matt. vi. 13',
          b: 'Matthew',
          c: 6,
          v: '13',
          k: 'compare',
        },
        '. All early liturgical literature tends in the same direction; comp. Apostolic Constitutions, vii. 24.',
      ],
      '7': [
        'This is in accordance with Jewish usage. ',
        {
          t: 'Dan. vi. 10',
          b: 'Daniel',
          c: 6,
          v: '10',
          k: 'compare',
        },
        '; ',
        {
          t: 'Ps. lv. 17',
          b: 'Psalm',
          c: 55,
          v: '17',
          k: 'compare',
        },
        '. Comp. ',
        {
          t: 'Acts iii. 1',
          b: 'Acts',
          c: 3,
          v: '1',
          k: 'compare',
        },
        ', ',
        {
          t: 'x. 9',
          b: 'Acts',
          c: 10,
          v: '9',
          k: 'compare',
        },
        '.',
      ],
    },
  },
  {
    n: 9,
    title: 'The Thanksgiving (Eucharist)',
    verses: [
      {
        n: 1,
        text: 'Now concerning the Thanksgiving (Eucharist), thus give thanks.',
        marks: [],
      },
      {
        n: 2,
        text: 'First, concerning the cup: We thank thee, our Father, for the holy vine of David Thy servant, which Thou madest known to us through Jesus Thy Servant; to Thee be the glory for ever.',
        marks: [
          [26, 2],
          [93, 3],
        ],
      },
      {
        n: 3,
        text: 'And concerning the broken bread: We thank Thee, our Father, for the life and knowledge which Thou madest known to us through Jesus Thy Servant; to Thee be the glory for ever.',
        marks: [[32, 4]],
      },
      {
        n: 4,
        text: 'Even as this broken bread was scattered over the hills, and was gathered together and became one, so let Thy Church be gathered together from the ends of the earth into Thy kingdom; for Thine is the glory and the power through Jesus Christ for ever.',
        marks: [
          [55, 5],
          [181, 6],
        ],
      },
      {
        n: 5,
        text: 'But let no one eat or drink of your Thanksgiving (Eucharist), but they who have been baptized into the name of the Lord; for concerning this also the Lord hath said, Give not that which is holy to the dogs.',
        marks: [[206, 7]],
      },
    ],
    notes: {
      '1': [
        'The eucharistic prayers of this and the following chapter are only partially reproduced in Apostolic Constitutions, vii. 25, 26; that of verse 2 has no parallel.',
      ],
      '2': [
        'This is a variation from the order of the New Testament and of all liturgies: probably this led to its omission in Apostolic Constitutions. The word “for” may be substituted for “concerning” here and in verse 3. [Possibly a response for recipients.]',
      ],
      '3': [
        'Peculiar to this passage, but derived from a common scriptural figure and from the paschal formula. Comp. especially ',
        {
          t: 'John xv. 1',
          b: 'John',
          c: 15,
          v: '1',
          k: 'compare',
        },
        '; ',
        {
          t: 'Matt. xxvi. 29',
          b: 'Matthew',
          c: 26,
          v: '29',
          k: 'compare',
        },
        '; ',
        {
          t: 'Mark xiv. 25',
          b: 'Mark',
          c: 14,
          v: '25',
          k: 'compare',
        },
        '.',
      ],
      '4': [
        'The word κλάσμα is found in the accounts of the feeding of the multitude (',
        {
          t: 'Matt. xiv. 20',
          b: 'Matthew',
          c: 14,
          v: '20',
          k: 'compare',
        },
        ', ',
        {
          t: 'xv. 37',
          b: 'Matthew',
          c: 15,
          v: '37',
          k: 'compare',
        },
        ', and parallels); it was naturally applied to the broken bread of the Eucharist.',
      ],
      '5': [
        'This reference to “hills,” or “mountains,” is used as an argument against the Egyptian origin of the Teaching.',
      ],
      '6': [
        'This part of the verse is found in Apostolic Constitutions. Schaff properly calls attention to the distinction here made between “Thy Church” and “Thy kingdom.”',
      ],
      '7': [
        {
          t: 'Matt. vii. 6',
          b: 'Matthew',
          c: 7,
          v: '6',
          k: 'named',
        },
        '.',
      ],
    },
  },
  {
    n: 10,
    title: 'Prayer After Communion',
    verses: [
      {
        n: 1,
        text: 'But after ye are filled, thus give thanks:',
        marks: [[24, 2]],
      },
      {
        n: 2,
        text: 'We thank Thee, holy Father, for Thy holy name which Thou didst cause to tabernacle in our hearts, and for the knowledge and faith and immortality, which Thou madest known to us through Jesus Thy Servant; to Thee be the glory for ever.',
        marks: [],
      },
      {
        n: 3,
        text: 'Thou, Master almighty, didst create all things for Thy name’s sake; Thou gavest food and drink to men for enjoyment, that they might give thanks to Thee; but to us Thou didst freely give spiritual food and drink and life eternal through Thy Servant.',
        marks: [[249, 3]],
      },
      {
        n: 4,
        text: 'Before all things we thank Thee that Thou art mighty; to Thee be the glory for ever.',
        marks: [],
      },
      {
        n: 5,
        text: 'Remember, Lord, Thy Church, to deliver it from all evil and to make it perfect in Thy love, and gather it from the four winds, sanctified for Thy kingdom which Thou hast prepared for it; for Thine is the power and the glory for ever.',
        marks: [[186, 4]],
      },
      {
        n: 6,
        text: 'Let grace come, and let this world pass away. Hosanna to the God (Son) of David! If any one is holy, let him come; if any one is not so, let him repent. Maran atha. Amen.',
        marks: [
          [45, 5],
          [70, 6],
          [152, 7],
          [164, 8],
        ],
      },
      {
        n: 7,
        text: 'But permit the prophets to make Thanksgiving as much as they desire.',
        marks: [[68, 9]],
      },
    ],
    notes: {
      '1': [
        'This post-communion thanksgiving is found in Apostolic Constitutions, vii. 26, but with many omissions, alterations, and additions. Still, the correspondence in thought and language is very remarkable. Schaff cites a similar prayer at the Passover (after the Hallel cup).',
      ],
      '2': [
        '“After the participation” (Apostolic Constitutions) points to a distinct Eucharistic service. Here the Lord’s Supper is evidently connected with the Agape [a noteworthy suggestion]; comp. ',
        {
          t: '1 Cor. xi. 20–22, 33',
          b: '1 Corinthians',
          c: 11,
          v: '20-22, 33',
          k: 'compare',
        },
        '. This is an evidence of early date; comp. Justin Martyr, Apol. i. chaps. 64–66, where the Lord’s Supper is shown to be distinct (Ante-Nicene Fathers, i. pp. 185, 186).',
      ],
      '3': [
        'This last clause has no parallel in Apostolic Constitutions, and points to an earlier and more spiritual conception of the Eucharist. Verse 4 also is peculiar to this passage.',
      ],
      '4': [
        'The above rendering follows Bryennios; that of Harnack (formerly accepted by Hall and Napier) is: “Gather it, sanctified, from the four winds, into Thy kingdom,” etc. The phrase “from the four winds” recalls ',
        {
          t: 'Matt. xxiv. 31',
          b: 'Matthew',
          c: 24,
          v: '31',
          k: 'compare',
        },
        '.',
      ],
      '5': [
        'This is peculiar; but comp. ',
        {
          t: '1 Cor. vii. 31',
          b: '1 Corinthians',
          c: 7,
          v: '31',
          k: 'compare',
        },
        ' for the last clause.',
      ],
      '6': [
        'The Codex reads τῷ ὺεῷ, which Bryennios alters to τῷ ὺιῷ. The former is the more difficult reading, and is defended by Harnack.',
      ],
      '7': [
        'This exhortation indicates a mixed assembly; comp. Apostolic Constitutions. [If so, it belongs to the Agape.]',
      ],
      '8': [
        {
          t: 'Cor. xvi. 22',
          b: '1 Corinthians',
          c: 16,
          v: '22',
          k: 'named',
        },
        ', Revised Version, margin: “That is, our Lord cometh.” Comp. ',
        {
          t: 'Rev. xxii. 20',
          b: 'Revelation',
          c: 22,
          v: '20',
          k: 'compare',
        },
        '.',
      ],
      '9': [
        'A limitation as compared with ',
        {
          t: '1 Cor. Xiv. 29, 31',
          b: '1 Corinthians',
          c: 14,
          v: '29, 31',
          k: 'compare',
        },
        ', and yet indicating a combination of extemporaneous devotion with the liturgical form. The verse prepares the way for the next chapter.',
      ],
    },
  },
  {
    n: 11,
    title: 'Concerning Teachers, Apostles, and Prophets',
    verses: [
      {
        n: 1,
        text: 'Whosoever, therefore, cometh and teacheth you all these things that have been said before, receive him.',
        marks: [[103, 2]],
      },
      {
        n: 2,
        text: 'But if the teacher himself turn and teach another doctrine to the destruction of this, hear him not; but if he teach so as to increase righteousness and the knowledge of the Lord, receive him as the Lord.',
        marks: [[31, 3]],
      },
      {
        n: 3,
        text: 'But concerning the apostles and prophets, according to the decree of the Gospel, thus do.',
        marks: [],
      },
      {
        n: 4,
        text: 'Let every apostle that cometh to you be received as the Lord.',
        marks: [[61, 4]],
      },
      {
        n: 5,
        text: 'But he shall not remain except one day; but if there be need, also the next; but if he remain three days, he is a false prophet.',
        marks: [],
      },
      {
        n: 6,
        text: 'And when the apostle goeth away, let him take nothing but bread until he lodgeth; but if he ask money, he is a false prophet.',
        marks: [[81, 5]],
      },
      {
        n: 7,
        text: 'And every prophet that speaketh in the Spirit ye shall neither try nor judge; for every sin shall be forgiven, but this sin shall not be forgiven.',
        marks: [
          [45, 6],
          [146, 7],
        ],
      },
      {
        n: 8,
        text: 'But not every one that speaketh in the Spirit is a prophet; but only if he hold the ways of the Lord. Therefore from their ways shall the false prophet and the prophet be known.',
        marks: [],
      },
      {
        n: 9,
        text: 'And every prophet who ordereth a meal in the Spirit eateth not from it, except indeed he be a false prophet;',
        marks: [[37, 8]],
      },
      {
        n: 10,
        text: 'and every prophet who teacheth the truth, if he do not what he teacheth, is a false prophet.',
        marks: [],
      },
      {
        n: 11,
        text: 'And every prophet, proved true, working unto the mystery of the Church in the world, yet not teaching others to do what he himself doeth, shall not be judged among you, for with God he hath his judgment; for so did also the ancient prophets. But whoever saith in the Spirit, Give me money, or something else, ye shall not listen to him; but if he saith to you to give for others’ sake who are in need, let no one judge him.',
        marks: [
          [31, 9],
          [84, 10],
        ],
      },
    ],
    notes: {
      '1': [
        'The Apostolic Constitutions (vii. 27) present scarcely any parallel to this chapter, which points to an earlier period, when ecclesiastical polity was less developed, and the travelling “Apostles” and “Prophets” here spoken of were numerous. [Elucidation II.]',
      ],
      '2': ['This refers to all teachers, more fully described afterwards.'],
      '3': ['Lit. “being turned:” i.e. turned from the truth, perverted.'],
      '4': [
        {
          t: 'Matt. x. 40',
          b: 'Matthew',
          c: 10,
          v: '40',
          k: 'named',
        },
        '. The mention of apostles here has caused much discussion, but there are many indications that travelling evangelists were thus termed for some time after the apostolic age. Bishop Lightfoot has shown, that, even in the New Testament, a looser use of the term applied it to others than the Twelve. Comp. ',
        {
          t: 'Rom. xvi. 7',
          b: 'Romans',
          c: 16,
          v: '7',
          k: 'compare',
        },
        '; ',
        {
          t: '1 Cor. xv. 5, 7',
          b: '1 Corinthians',
          c: 15,
          v: '5, 7',
          k: 'compare',
        },
        ' (?); ',
        {
          t: 'Gal. i. 19',
          b: 'Galatians',
          c: 1,
          v: '19',
          k: 'compare',
        },
        '; ',
        {
          t: '1 Thess. ii. 6',
          b: '1 Thessalonians',
          c: 2,
          v: '6',
          k: 'compare',
        },
        ': also, as applied to Barnabas, ',
        {
          t: 'Acts xiv. 4, 14',
          b: 'Acts',
          c: 14,
          v: '4, 14',
          k: 'compare',
        },
        '.',
      ],
      '5': ['Reach a place where he can lodge.'],
      '6': [
        'Under the influence of the charismatic gift spoken of in ',
        {
          t: '1 Cor. xii. 3',
          b: '1 Corinthians',
          c: 12,
          v: '3',
          k: 'compare',
        },
        ', ',
        {
          t: 'xiv. 2',
          b: '1 Corinthians',
          c: 14,
          v: '2',
          k: 'compare',
        },
        '. Another indication of an early date.',
      ],
      '7': [
        'Probably a reference to the sin against the Holy Spirit. ',
        {
          t: 'Matt. xii. 31, 32',
          b: 'Matthew',
          c: 12,
          v: '31, 32',
          k: 'compare',
        },
        '; ',
        {
          t: 'Mark iii. 29, 30',
          b: 'Mark',
          c: 3,
          v: '29, 30',
          k: 'compare',
        },
        '.',
      ],
      '8': ['Probably a love-feast, commanded by the prophet in his peculiar utterance.'],
      '9': ['ἀληθινός, “genuine.”'],
      '10': [
        'ποιῶν εἰς μυστήριον κοσμικὸν ἐκκλησίας, “working unto a worldly mystery of (the) Church,” or “making assemblies for a worldly mystery.” Either rendering is grammatical: neither is very intelligible. The paraphrase in the above version presents one leading view of this difficult passage: the mystery is the Church, and a worldly one, because the Church is in the world. The other leading view joins ἐκκλησίας (as accusative) with ποιῶν, “making assemblies for a worldly mystery.” So Bryennios, who regards the worldly mystery as a symbolical act of the prophet. Others suggest, as the mystery for which the assemblies are called, revelation of future events, celibacy, the Eucharist, the ceremonial law. It seems, at all events, to point to incipient fanaticism on the part of the prophets of those days. [Elucidation III.] This was likely to take the form either of asceticism or of extravagant predictions and mystical fancies about the Church in the world. Did we know the place and the time more accurately, we might decide which was meant. This caution was evidently needed: Let God judge such extravagances.',
      ],
    },
  },
  {
    n: 12,
    title: 'Reception of Christians',
    verses: [
      {
        n: 1,
        text: 'But let every one that cometh in the name of the Lord be received, and afterward ye shall prove and know him; for ye shall have understanding right and left.',
        marks: [[66, 2]],
      },
      {
        n: 2,
        text: 'If he who cometh is a wayfarer, assist him as far as ye are able; but he shall not remain with you, except for two or three days, if need be.',
        marks: [],
      },
      {
        n: 3,
        text: 'But if he willeth to abide with you, being an artisan, let him work and eat; but if he hath no trade,',
        marks: [[76, 3]],
      },
      {
        n: 4,
        text: 'according to your understanding see to it that, as a Christian, he shall not live with you idle.',
        marks: [[63, 4]],
      },
      {
        n: 5,
        text: 'But if he willeth not to do, he is a Christ-monger. Watch that ye keep aloof from such.',
        marks: [[51, 5]],
      },
    ],
    notes: {
      '1': [
        'Verse 1 is almost identical with the beginning of Apostolic Constitutions, vii. 28; the remaining verses have no parallel.',
      ],
      '2': ['All professed Christians are meant.'],
      '3': [
        'Comp. ',
        {
          t: '2 Thess. iii. 10',
          b: '2 Thessalonians',
          c: 3,
          v: '10',
          k: 'compare',
        },
        '.',
      ],
      '4': ['The term occurs only here in the Teaching.'],
      '5': [
        '“Christ-trafficker.” The abuse of Christian fellowship and hospitality naturally followed the remarkable extension of Christianity. This expressive term was coined to designate the class of idlers who would make gain out of their professed Christianity. It occurs in the longer form of the Ignatian Epistles (Trallians, vi.) and in literature of the fourth century.',
      ],
    },
  },
  {
    n: 13,
    title: 'Support of Prophets',
    verses: [
      {
        n: 1,
        text: 'But every true prophet that willeth to abide among you is worthy of his support.',
        marks: [
          [54, 2],
          [80, 3],
        ],
      },
      {
        n: 2,
        text: 'So also a true teacher is himself worthy, as the workman, of his support.',
        marks: [[73, 4]],
      },
      {
        n: 3,
        text: 'Every first-fruit, therefore, of the products of wine-press and threshing-floor, of oxen and of sheep, thou shalt take and give to the prophets, for they are your high priests.',
        marks: [[176, 5]],
      },
      {
        n: 4,
        text: 'But if ye have not a prophet, give it to the poor.',
        marks: [],
      },
      {
        n: 5,
        text: 'If thou makest a batch of dough, take the first-fruit and give according to the commandment.',
        marks: [],
      },
      {
        n: 6,
        text: 'So also when thou openest a jar of wine or of oil, take the first-fruit and give it to the prophets;',
        marks: [],
      },
      {
        n: 7,
        text: 'and of money (silver) and clothing and every possession, take the first-fruit, as it may seem good to thee, and give according to the commandment.',
        marks: [],
      },
    ],
    notes: {
      '1': [
        'A large part of this chapter is found in Apostolic Constitutions, vii. 28, 29, but with modifications and additions indicating a later date.',
      ],
      '2': [
        '“Who will settle among you” (Hitchcock and Brown). The itinerant prophets might become stationary, we infer. Chaps. xi.-xv. point to a movement from an itinerant and extraordinary ministry to a more settled one.',
      ],
      '3': ['Lit., “nourishment,” “food.”'],
      '4': [
        {
          t: 'Matt. x. 10',
          b: 'Matthew',
          c: 10,
          v: '10',
          k: 'named',
        },
        '; comp. ',
        {
          t: 'Luke x. 7',
          b: 'Luke',
          c: 10,
          v: '7',
          k: 'compare',
        },
        '.',
      ],
      '5': [
        'This phrase, indicating a sacerdotal view of the ministry, seems to point to a later date than that claimed for the Teaching. Some regard it as an interpolation: others take it in a figurative sense. In Apostolic Constitutions the sacerdotal view is more marked. [',
        {
          t: '1 Pet. ii. 9',
          b: '1 Peter',
          c: 2,
          v: '9',
          k: 'compare',
        },
        '. If the plebs = “priests,” prophets = “high priests.”] Here the term is restricted to the prophets: compare Schaff in loco.',
      ],
    },
  },
  {
    n: 14,
    title: 'Christian Assembly on the Lord’s Day',
    verses: [
      {
        n: 1,
        text: 'But every Lord’s day do ye gather yourselves together, and break bread, and give thanksgiving after having confessed your transgressions, that your sacrifice may be pure.',
        marks: [
          [20, 2],
          [137, 3],
          [170, 4],
        ],
      },
      {
        n: 2,
        text: 'But let no one that is at variance with his fellow come together with you, until they be reconciled, that your sacrifice may not be profaned.',
        marks: [[34, 5]],
      },
      {
        n: 3,
        text: 'For this is that which was spoken by the Lord: In every place and time offer to me a pure sacrifice; for I am a great King, saith the Lord, and my name is wonderful among the nations.',
        marks: [
          [100, 6],
          [183, 7],
        ],
      },
    ],
    notes: {
      '1': [
        'Verses 1 and 3 are given substantially in Apostolic Constitutions, vii. 30. This chapter would seem to belong more properly before chap. viii.; but the same order of topics is followed in Apostolic Constitutions,—a remarkable proof of literary connection.',
      ],
      '2': [
        'Comp. ',
        {
          t: 'Rev. i. 10',
          b: 'Revelation',
          c: 1,
          v: '10',
          k: 'compare',
        },
        '. Here the full form is κατὰ κυριακὴν δὲ Κυρίον. If the early date is allowed, this verse confirms the view that from the first the Lord’s Day was observed, and that, too, by a eucharistic celebration.',
      ],
      '3': ['Comp chap. iv. 14. No parallel in Apostolic Constitutions.'],
      '4': [
        'On this spiritual sense of “sacrifice,” comp. ',
        {
          t: 'Rom. xii. 1',
          b: 'Romans',
          c: 12,
          v: '1',
          k: 'compare',
        },
        '; ',
        {
          t: 'Phil. ii. 17',
          b: 'Philippians',
          c: 2,
          v: '17',
          k: 'compare',
        },
        '; ',
        {
          t: 'Heb. xiii. 15',
          b: 'Hebrews',
          c: 13,
          v: '15',
          k: 'compare',
        },
        '; ',
        {
          t: '1 Pet. ii. 5',
          b: '1 Peter',
          c: 2,
          v: '5',
          k: 'compare',
        },
        '.',
      ],
      '5': [
        '“That hath the (or, any) dispute” (ἀμφιβολίαν); comp. ',
        {
          t: 'Matt. v. 23, 24',
          b: 'Matthew',
          c: 5,
          v: '23, 24',
          k: 'compare',
        },
        '.',
      ],
      '6': [
        '[See ',
        {
          t: 'Mal. i. 11',
          b: 'Malachi',
          c: 1,
          v: '11',
          k: 'compare',
        },
        '. See Irenæus, cap. xvii. 5, vol. i. p. 484.]',
      ],
      '7': [
        {
          t: 'Mal. i. 11, 14',
          b: 'Malachi',
          c: 1,
          v: '11, 14',
          k: 'named',
        },
        '. Quoted in Apostolic Constitutions and by several Ante-Nicene Fathers, with the same reference to the Eucharist.',
      ],
    },
  },
  {
    n: 15,
    title: 'Bishops and Deacons; Christian Reproof',
    verses: [
      {
        n: 1,
        text: 'Appoint, therefore, for yourselves, bishops and deacons worthy of the Lord, men meek, and not lovers of money, and truthful and proved; for they also render to you the service of prophets and teachers.',
        marks: [
          [110, 2],
          [175, 3],
        ],
      },
      {
        n: 2,
        text: 'Despise them not therefore, for they are your honoured ones, together with the prophets and teachers.',
        marks: [],
      },
      {
        n: 3,
        text: 'And reprove one another, not in anger, but in peace, as ye have it in the Gospel; but to every one that acts amiss against another, let no one speak, nor let him hear aught from you until he repent.',
        marks: [
          [81, 4],
          [114, 5],
        ],
      },
      {
        n: 4,
        text: 'But your prayers and alms and all your deeds so do, as ye have it in the Gospel of our Lord.',
        marks: [[92, 6]],
      },
    ],
    notes: {
      '1': [
        'The larger part of verse 1, and a clause from verses 2, 3, respectively, are found in Apostolic Constitutions, vii. 31. Verses 1, 2, both in the use of terms and in the Church polity indicated, point to an early date: (1) There are evident marks of a transition from extraordinary to ordinary ministers. (2) The distinction between bishops and elders does not appear [',
        {
          t: '1 Pet. v. 1',
          b: '1 Peter',
          c: 5,
          v: '1',
          k: 'compare',
        },
        '. Vol. i. p. 16, this series], and yet it is found in Ignatius. (3) The word χειροτονέω is here used in the sense of “elect” or “appoint” (by show of hands), and not in that of “ordain” (by laying on of hands). The former is the New Testament sense (',
        {
          t: 'Acts xiv. 23',
          b: 'Acts',
          c: 14,
          v: '23',
          k: 'compare',
        },
        '; ',
        {
          t: '2 Cor. viii. 19',
          b: '2 Corinthians',
          c: 8,
          v: '19',
          k: 'compare',
        },
        '), also in Ignatius; the latter sense is found in Apostolic Canons, i. (4) The choice by the people also indicates an early period.',
      ],
      '2': [
        'Comp. ',
        {
          t: '1 Tim. iii. 4',
          b: '1 Timothy',
          c: 3,
          v: '4',
          k: 'compare',
        },
        '.',
      ],
      '3': [
        'Or, “ministry.” This clause and the following verse indicate that the extraordinary ministers were as yet more highly regarded.',
      ],
      '4': [
        'Comp. ',
        {
          t: 'Matt. xviii. 15–17',
          b: 'Matthew',
          c: 18,
          v: '15-17',
          k: 'compare',
        },
        '.',
      ],
      '5': [
        'The word ἀστοχέω, occurring here, means “to miss the mark;” in New Testament, “to err” or, “swerve.” See ',
        {
          t: '1 Tim. i. 6',
          b: '1 Timothy',
          c: 1,
          v: '6',
          k: 'compare',
        },
        ', ',
        {
          t: 'vi. 21',
          b: '1 Timothy',
          c: 6,
          v: '21',
          k: 'compare',
        },
        '; ',
        {
          t: '2 Tim. ii. 18',
          b: '2 Timothy',
          c: 2,
          v: '18',
          k: 'compare',
        },
        '.',
      ],
      '6': [
        'The reference here is probably to the Sermon on the Mount: ',
        {
          t: 'Matt. v.-vii.',
          b: 'Matthew',
          c: 5,
          v: '',
          e: 7,
          k: 'compare',
        },
        ', especially to chap. vi.',
      ],
    },
  },
  {
    n: 16,
    title: 'Watchfulness; The Coming of the Lord',
    verses: [
      {
        n: 1,
        text: 'Watch for your life’s sake. Let not your lamps be quenched, nor your loins unloosed; but be ye ready, for ye know not the hour in which our Lord cometh.',
        marks: [
          [27, 2],
          [84, 3],
          [152, 4],
        ],
      },
      {
        n: 2,
        text: 'But often shall ye come together, seeking the things which are befitting to your souls: for the whole time of your faith will not profit you, if ye be not made perfect in the last time.',
        marks: [[141, 5]],
      },
      {
        n: 3,
        text: 'For in the last days false prophets and corrupters shall be multiplied, and the sheep shall be turned into wolves, and love shall be turned into hate;',
        marks: [
          [20, 6],
          [150, 7],
        ],
      },
      {
        n: 4,
        text: 'for when lawlessness increaseth, they shall hate and persecute and betray one another, and then shall appear the world-deceiver as the Son of God, and shall do signs and wonders, and the earth shall be delivered into his hands, and he shall do iniquitous things which have never yet come to pass since the beginning.',
        marks: [
          [86, 8],
          [127, 9],
          [146, 10],
          [178, 11],
        ],
      },
      {
        n: 5,
        text: 'Then shall the creation of men come into the fire of trial, and many shall be made to stumble and shall perish; but they that endure in their faith shall be saved from under the curse itself.',
        marks: [
          [59, 12],
          [162, 13],
          [191, 14],
        ],
      },
      {
        n: 6,
        text: 'And then shall appear the signs of the truth; first, the sign of an out-spreading in heaven; then the sign of the sound of the trumpet; and the third, the resurrection of the dead;',
        marks: [
          [45, 15],
          [81, 16],
        ],
      },
      {
        n: 7,
        text: 'yet not of all, but as it is said: The Lord shall come and all His saints with Him.',
        marks: [[83, 17]],
      },
      {
        n: 8,
        text: 'Then shall the world see the Lord coming upon the clouds of heaven.',
        marks: [[67, 18]],
      },
    ],
    notes: {
      '1': [
        'The resemblance between this chapter and Apostolic Constitutions, vii. 31, 32, is mainly in order of topics and in the identity of some phrases and terms. Verses 3 and 4 (to the word “world-deceiver”) are reproduced almost verbatim. That the writer of the Teaching used Matt. xxiv. is extremely probable, but the connection of Apostolic Constitutions, with this passage is evident. In Barnabas, iv., there are a few corresponding phrases.',
      ],
      '2': ['Or, “over your life;” the clause occurs verbatim in Apostolic Constitutions.'],
      '3': [
        'Comp. ',
        {
          t: 'Luke xii. 35',
          b: 'Luke',
          c: 12,
          v: '35',
          k: 'compare',
        },
        ', which is exactly cited in Apostolic Constitutions.',
      ],
      '4': [
        {
          t: 'Matt. xxiv. 42',
          b: 'Matthew',
          c: 24,
          v: '42',
          k: 'named',
        },
        '.',
      ],
      '5': ['Here Barnabas, iv., furnishes a parallel.'],
      '6': [
        'This reference to the last days as present or impending is an evidence of early date; comp. Barnabas, iv., and many passages in the New Testament. The mistake has been in measuring God’s prophetic chronology by our mathematical standard of years.',
      ],
      '7': [
        'Comp. ',
        {
          t: 'Matt. xxiv. 11, 12',
          b: 'Matthew',
          c: 24,
          v: '11, 12',
          k: 'compare',
        },
        '.',
      ],
      '8': [
        'Comp. ',
        {
          t: 'Matt. xxiv. 10',
          b: 'Matthew',
          c: 24,
          v: '10',
          k: 'compare',
        },
        '.',
      ],
      '9': [
        'ὁ κοσμοπλάνος, found only here and in Apostolic Constitutions, vii. 32. Comp. ',
        {
          t: '2 Thess. ii. 3, 4, 8',
          b: '2 Thessalonians',
          c: 2,
          v: '3, 4, 8',
          k: 'compare',
        },
        '; ',
        {
          t: 'Rev. xii. 9',
          b: 'Revelation',
          c: 12,
          v: '9',
          k: 'compare',
        },
        '.',
      ],
      '10': [
        'Not found in Apostolic Constitutions. The expression plainly implies the belief that Jesus Christ was Son of God.',
      ],
      '11': [
        'Comp. ',
        {
          t: 'Matt. xxiv. 24',
          b: 'Matthew',
          c: 24,
          v: '24',
          k: 'compare',
        },
        '. The rest of the verse has no parallel.',
      ],
      '12': [
        'Comp. ',
        {
          t: '1 Pet. iv. 12',
          b: '1 Peter',
          c: 4,
          v: '12',
          k: 'compare',
        },
        '. where πύρωσις also occurs.',
      ],
      '13': [
        'Comp. ',
        {
          t: 'Matt x. 22',
          b: 'Matthew',
          c: 10,
          v: '22',
          k: 'compare',
        },
        ' and similar passages; none of them directly cited here.',
      ],
      '14': [
        'ὑπ’ αὐτοῦ τοῦ καταθέματος, “from under the curse itself:” namely, that which has just been described. Bryennios and others render “by the curse Himself;” that is, Christ, whom they were tempted to revile. All other interpretations either rest on textual emendations or are open to grammatical objections. Of the two given above, that of Hall and Napier seems preferable.',
      ],
      '15': [
        '“Truth” might refer to Christ Himself, but the personal advent is spoken of in verse 8; it is better, then, to refer it to the truth respecting the parousia held by the early Christians. For this belief they were mocked, and hence dwelt upon it and the prophecies respecting it. The verse is probably based upon ',
        {
          t: 'Matt. xxiv. 30, 31',
          b: 'Matthew',
          c: 24,
          v: '30, 31',
          k: 'compare',
        },
        '; but some find here, as in verse 4, an allusion to Paul’s eschatological statements in the Epistles to the Thessalonians.',
      ],
      '16': [
        'Professor Hall now prefers to render ἐκπετάσεως, “outspreading,” instead of “unrolling,” as in his version originally. Hitchcock and Brown, Schaff, and others, prefer “opening;” that is, the apparent opening in heaven through which the Lord will descend. “Outspreading” is usually explained (so Professor Hall) as meaning the expanded sign of the cross in the heavens, the patristic interpretation of ',
        {
          t: 'Matt. xxiv. 30',
          b: 'Matthew',
          c: 24,
          v: '30',
          k: 'compare',
        },
        '. Bryennios and Farrar refer it to the flying forth of the saints to meet the Lord. There are other interpretations based on textual emendations. As the word is very rare, it is difficult to determine the exact sense. “Opening” seems lexically allowable and otherwise free from objection.',
      ],
      '17': [
        {
          t: 'Zech. xiv. 5',
          b: 'Zechariah',
          c: 14,
          v: '5',
          k: 'named',
        },
        '. This citation is given substantially in Apostolic Constitutions. As here used, it seems to point to the first resurrection. Comp. ',
        {
          t: '1 Thess. iv. 17',
          b: '1 Thessalonians',
          c: 4,
          v: '17',
          k: 'compare',
        },
        '; ',
        {
          t: '1 Cor. xv. 23',
          b: '1 Corinthians',
          c: 15,
          v: '23',
          k: 'compare',
        },
        '; ',
        {
          t: 'Rev. xx. 5',
          b: 'Revelation',
          c: 20,
          v: '5',
          k: 'compare',
        },
        '. Probably it is based upon the Pauline eschatology rather than upon that of the Apocalypse. At all events, there is no allusion to the millennial statement of the latter. Since there was in the early Church, in connection with the expectation of the speedy coming of Christ, a marked tendency to Chiliasm, the silence respecting the millennium may indicate that the writer was not acquainted with the Apocalypse. This inference is allowable, however, only on the assumption of the early date of the Teaching.',
      ],
      '18': [
        'Comp. ',
        {
          t: 'Matt. xxiv. 30',
          b: 'Matthew',
          c: 24,
          v: '30',
          k: 'compare',
        },
        '. The conclusion is abrupt, and in Apostolic Constitutions the New-Testament doctrine of future punishment and reward is added. The absence of all reference to the destruction of Jerusalem would indicate that some time had elapsed since that event. An interval of from thirty to sixty years may well be claimed.',
      ],
    },
  },
];
