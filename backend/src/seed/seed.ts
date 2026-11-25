import type { MemoryRepository, SeedContent } from "../repo/memory.js";
import type {
  AnswerRecord,
  CourseRecord,
  GrammarTopicRecord,
  LanguageRecord,
  LessonRecord,
  ModuleRecord,
  QuestionRecord,
  QuizRecord,
  VocabularyRecord
} from "../repo/types.js";
import { hashPassword } from "../utils/password.js";

const lang = (id: string, name: string, code: string, isActive = true): LanguageRecord => ({ id, name, code, isActive });

const LANGUAGES: LanguageRecord[] = [
  lang("lang_es", "Spanish", "es"),
  lang("lang_fr", "French", "fr"),
  lang("lang_en", "English", "en"),
  lang("lang_de", "German", "de")
];

interface LessonSeed {
  id: string;
  title: string;
  description: string;
  objectives: string[];
  content: string;
  vocabulary: Array<[word: string, translation: string, definition: string, example: string]>;
  grammar?: { title: string; explanation: string; rules: string[]; examples: string[] };
  quiz: Array<{
    text: string;
    type: QuestionRecord["questionType"];
    answers: Array<[text: string, correct: boolean, matchKey?: string]>;
  }>;
}

const words = (vid: string, lessonId: string, rows: LessonSeed["vocabulary"]): VocabularyRecord[] =>
  rows.map(([word, translation, definition, example], i) => ({
    id: `${vid}_v${i + 1}`,
    lessonId,
    word,
    translation,
    definition,
    example,
    pronunciationUrl: null,
    imageUrl: null
  }));

const grammar = (lessonId: string, g: NonNullable<LessonSeed["grammar"]>): GrammarTopicRecord => ({
  id: `${lessonId}_g1`,
  lessonId,
  title: g.title,
  explanation: g.explanation,
  rules: g.rules,
  examples: g.examples
});

const quizFor = (
  lessonId: string,
  rows: LessonSeed["quiz"]
): { quiz: QuizRecord; questions: Array<{ question: QuestionRecord; answers: AnswerRecord[] }> } => {
  const quiz: QuizRecord = { id: `${lessonId}_quiz`, lessonId, title: "Check your understanding", passingScore: 70 };
  const questions = rows.map((row, qi) => {
    const question: QuestionRecord = {
      id: `${lessonId}_q${qi + 1}`,
      quizId: quiz.id,
      questionText: row.text,
      questionType: row.type,
      points: 1,
      orderNumber: qi + 1
    };
    const answers: AnswerRecord[] = row.answers.map(([answerText, isCorrect, matchKey], ai) => ({
      id: `${question.id}_a${ai + 1}`,
      questionId: question.id,
      answerText,
      isCorrect,
      matchKey: matchKey ?? null
    }));
    return { question, answers };
  });
  return { quiz, questions };
};

const SPANISH_LESSONS: LessonSeed[] = [
  {
    id: "lesson_es_a1_01",
    title: "Greetings and introductions",
    description: "Say hello, introduce yourself, and ask someone's name.",
    objectives: ["Greet someone at any time of day", "Introduce yourself", "Ask and answer ¿Cómo te llamas?"],
    content:
      "Spanish greetings change with the time of day: buenos días until midday, buenas tardes until dark, buenas noches after that. Introduce yourself with Me llamo… and ask the other person with ¿Cómo te llamas?",
    vocabulary: [
      ["hola", "hello", "A general greeting at any time", "¡Hola! ¿Qué tal?"],
      ["buenos días", "good morning", "Greeting used before midday", "Buenos días, señora García."],
      ["me llamo", "my name is", "Literally 'I call myself'", "Me llamo Ana."],
      ["¿cómo te llamas?", "what is your name?", "Informal question", "Hola, ¿cómo te llamas?"],
      ["mucho gusto", "nice to meet you", "Said on first meeting", "Mucho gusto, Carlos."]
    ],
    grammar: {
      title: "The verb llamarse",
      explanation: "Reflexive verb used to give names. The pronoun changes with the person, not the name.",
      rules: ["me llamo — I am called", "te llamas — you are called", "se llama — he/she is called"],
      examples: ["Me llamo Luis.", "Ella se llama Marta."]
    },
    quiz: [
      { text: "Which greeting is used in the morning?", type: "multiple_choice", answers: [["Buenos días", true], ["Buenas noches", false], ["Hasta luego", false]] },
      { text: "'Mucho gusto' means 'nice to meet you'.", type: "true_false", answers: [["True", true], ["False", false]] },
      { text: "Complete: ___ llamo Pedro.", type: "fill_blank", answers: [["me", true], ["te", false]] },
      { text: "Match the English to the Spanish for 'hello'.", type: "matching", answers: [["hola", true, "hello"], ["adiós", false, "goodbye"]] }
    ]
  },
  {
    id: "lesson_es_a1_02",
    title: "Numbers and prices",
    description: "Count to twenty and ask what something costs.",
    objectives: ["Count from uno to veinte", "Ask ¿Cuánto cuesta?", "Understand prices in euros"],
    content:
      "Numbers from uno to diez are irregular in places: uno, dos, tres, cuatro, cinco, seis, siete, ocho, nueve, diez. From once to veinte the pattern is regular apart from the fused forms. Ask a price with ¿Cuánto cuesta? for one item and ¿Cuánto cuestan? for several.",
    vocabulary: [
      ["uno", "one", "The number 1", "Un café, por favor."],
      ["cinco", "five", "The number 5", "Cinco euros."],
      ["diez", "ten", "The number 10", "Diez minutos."],
      ["¿cuánto cuesta?", "how much does it cost?", "Asking a price for one item", "¿Cuánto cuesta el pan?"],
      ["barato", "cheap", "Low in price", "Es muy barato."]
    ],
    grammar: {
      title: "Question marks in Spanish",
      explanation: "Spanish opens questions with ¿ and closes with ?. Both are required.",
      rules: ["Every question opens with ¿", "Every question closes with ?"],
      examples: ["¿Cuánto cuesta?", "¿Dónde está el baño?"]
    },
    quiz: [
      { text: "How do you write ten?", type: "multiple_choice", answers: [["diez", true], ["doce", false], ["dos", false]] },
      { text: "¿Cuánto cuesta? asks about a price.", type: "true_false", answers: [["True", true], ["False", false]] },
      { text: "Complete: ___ euros, por favor. (five)", type: "fill_blank", answers: [["cinco", true]] },
      { text: "Match 'cheap'.", type: "matching", answers: [["barato", true, "cheap"], ["caro", false, "expensive"]] }
    ]
  },
  {
    id: "lesson_es_a1_03",
    title: "At the café",
    description: "Order food and drink politely.",
    objectives: ["Order with quisiera", "Ask for the bill", "Use por favor and gracias"],
    content:
      "Order with Quisiera… (I would like) rather than quiero, which sounds blunt. Ask for the bill with La cuenta, por favor.",
    vocabulary: [
      ["quisiera", "I would like", "Polite way to order", "Quisiera un té."],
      ["la cuenta", "the bill", "What you ask for at the end of a meal", "La cuenta, por favor."],
      ["agua", "water", "A drink", "Un agua sin gas."],
      ["el pan", "the bread", "Food", "Pan fresco."],
      ["gracias", "thank you", "Expressing thanks", "Muchas gracias."]
    ],
    quiz: [
      { text: "Which is the polite way to order?", type: "multiple_choice", answers: [["Quisiera un café", true], ["Dame un café", false], ["Café", false]] },
      { text: "'La cuenta' is the bill.", type: "true_false", answers: [["True", true], ["False", false]] },
      { text: "Complete: La ___, por favor.", type: "fill_blank", answers: [["cuenta", true]] },
      { text: "Match 'thank you'.", type: "matching", answers: [["gracias", true, "thank you"], ["perdón", false, "sorry"]] }
    ]
  },
  {
    id: "lesson_es_a1_04",
    title: "Family and friends",
    description: "Talk about the people close to you.",
    objectives: ["Name family members", "Use mi and mis", "Describe someone with ser"],
    content:
      "Use mi for one person and mis for several: mi madre, mis hermanos. Describe people with ser: Mi hermano es alto.",
    vocabulary: [
      ["la madre", "the mother", "Family member", "Mi madre es profesora."],
      ["el padre", "the father", "Family member", "Mi padre cocina bien."],
      ["el hermano", "the brother", "Family member", "Tengo dos hermanos."],
      ["la amiga", "the friend (female)", "A friend", "Ana es mi amiga."],
      ["alto", "tall", "Describing a person", "Mi primo es alto."]
    ],
    grammar: {
      title: "Possessives mi / mis",
      explanation: "The possessive agrees in number with the thing possessed, not with the owner.",
      rules: ["mi + singular noun", "mis + plural noun"],
      examples: ["mi hermana", "mis primos"]
    },
    quiz: [
      { text: "Choose the correct possessive: ___ hermanos.", type: "multiple_choice", answers: [["mis", true], ["mi", false], ["me", false]] },
      { text: "'El padre' means the father.", type: "true_false", answers: [["True", true], ["False", false]] },
      { text: "Complete: Mi ___ es profesora. (mother)", type: "fill_blank", answers: [["madre", true]] },
      { text: "Match 'tall'.", type: "matching", answers: [["alto", true, "tall"], ["bajo", false, "short"]] }
    ]
  },
  {
    id: "lesson_es_a1_05",
    title: "Days, dates and time",
    description: "Make appointments and say when things happen.",
    objectives: ["Name the days of the week", "Ask ¿A qué hora?", "Give a date"],
    content:
      "Days are lower case in Spanish: lunes, martes, miércoles, jueves, viernes, sábado, domingo. Ask the time with ¿A qué hora…? and answer with a la una or a las dos.",
    vocabulary: [
      ["lunes", "Monday", "Day of the week", "El lunes trabajo."],
      ["viernes", "Friday", "Day of the week", "Nos vemos el viernes."],
      ["hoy", "today", "The current day", "Hoy es martes."],
      ["mañana", "tomorrow", "The day after today", "Hasta mañana."],
      ["¿a qué hora?", "at what time?", "Asking the time of an event", "¿A qué hora empieza?"]
    ],
    quiz: [
      { text: "Which day comes after jueves?", type: "multiple_choice", answers: [["viernes", true], ["lunes", false], ["domingo", false]] },
      { text: "'Mañana' can mean tomorrow.", type: "true_false", answers: [["True", true], ["False", false]] },
      { text: "Complete: ___ es martes. (today)", type: "fill_blank", answers: [["hoy", true]] },
      { text: "Match 'Friday'.", type: "matching", answers: [["viernes", true, "Friday"], ["lunes", false, "Monday"]] }
    ]
  },
  {
    id: "lesson_es_a1_06",
    title: "Directions and getting around",
    description: "Ask where something is and understand the answer.",
    objectives: ["Ask ¿Dónde está…?", "Use a la derecha and a la izquierda", "Follow two-step directions"],
    content:
      "Ask ¿Dónde está el metro? and listen for a la derecha (on the right), a la izquierda (on the left), todo recto (straight on).",
    vocabulary: [
      ["¿dónde está?", "where is it?", "Asking for a location", "¿Dónde está el museo?"],
      ["a la derecha", "on the right", "Direction", "Gire a la derecha."],
      ["a la izquierda", "on the left", "Direction", "El banco está a la izquierda."],
      ["todo recto", "straight ahead", "Direction", "Siga todo recto."],
      ["cerca", "near", "Distance", "Está muy cerca."]
    ],
    quiz: [
      { text: "'Todo recto' means straight ahead.", type: "true_false", answers: [["True", true], ["False", false]] },
      { text: "Which phrase asks where something is?", type: "multiple_choice", answers: [["¿Dónde está?", true], ["¿Cuánto cuesta?", false], ["¿Cómo te llamas?", false]] },
      { text: "Complete: El banco está a la ___. (left)", type: "fill_blank", answers: [["izquierda", true]] },
      { text: "Match 'near'.", type: "matching", answers: [["cerca", true, "near"], ["lejos", false, "far"]] }
    ]
  }
];

const SPANISH_MODULES: ModuleRecord[] = [
  { id: "mod_es_a1_1", courseId: "course_es_a1", title: "First contact", orderNumber: 1 },
  { id: "mod_es_a1_2", courseId: "course_es_a1", title: "Everyday situations", orderNumber: 2 }
];

const moduleFor = (lessonId: string): string =>
  ["lesson_es_a1_01", "lesson_es_a1_02", "lesson_es_a1_03"].includes(lessonId) ? "mod_es_a1_1" : "mod_es_a1_2";

const spanishCourse: CourseRecord = {
  id: "course_es_a1",
  languageId: "lang_es",
  title: "Spanish for beginners",
  description: "Six short lessons that get you through a first week in a Spanish-speaking country.",
  level: "A1",
  isPublished: true
};

const lessonRecord = (seed: LessonSeed, index: number): LessonRecord => ({
  id: seed.id,
  courseId: "course_es_a1",
  moduleId: moduleFor(seed.id),
  title: seed.title,
  description: seed.description,
  objectives: seed.objectives,
  content: seed.content,
  completionCriteria: `Finish the lesson and score ${70}% or more on the quiz.`,
  orderNumber: index + 1,
  isPublished: true
});

const stubCourses: SeedContent["courses"] = [
  { languageId: "lang_fr", code: "course_fr_a1", title: "French for beginners" },
  { languageId: "lang_en", code: "course_en_a1", title: "English for beginners" },
  { languageId: "lang_de", code: "course_de_a1", title: "German for beginners" }
].map(({ languageId, code, title }) => {
  const course: CourseRecord = {
    id: code,
    languageId,
    title,
    description: "A starter course is being prepared. Browse the Spanish course to see how lessons look.",
    level: "A1",
    isPublished: true
  };
  const mod: ModuleRecord = { id: `${code}_mod1`, courseId: course.id, title: "Introduction", orderNumber: 1 };
  const lesson: LessonRecord = {
    id: `${code}_lesson1`,
    courseId: course.id,
    moduleId: mod.id,
    title: "Hello and goodbye",
    description: "Your first words.",
    objectives: ["Say hello", "Say goodbye"],
    content: "Placeholder lesson while the curriculum is authored in the admin dashboard.",
    completionCriteria: "Read the lesson.",
    orderNumber: 1,
    isPublished: false
  };
  return { course, modules: [mod], lessons: [{ lesson, vocabulary: [], grammar: [] }] };
});

/** Deterministic ids so a lesson URL is stable between restarts, the demo and the tests. */
export function seedContent(): SeedContent {
  return {
    languages: LANGUAGES,
    courses: [
      {
        course: spanishCourse,
        modules: SPANISH_MODULES,
        lessons: SPANISH_LESSONS.map((seed, index) => {
          const lesson = lessonRecord(seed, index);
          return {
            lesson,
            vocabulary: words(lesson.id, lesson.id, seed.vocabulary),
            grammar: seed.grammar ? [grammar(lesson.id, seed.grammar)] : [],
            quiz: quizFor(lesson.id, seed.quiz)
          };
        })
      },
      ...stubCourses
    ]
  };
}

/** Accounts the demo and the tests sign in with. Passwords are hashed at boot, never stored in code. */
export async function seedUsers(): Promise<NonNullable<SeedContent["users"]>> {
  return [
    {
      firstName: "Dana",
      lastName: "Okafor",
      email: "student@example.com",
      passwordHash: await hashPassword("Password123!"),
      role: "student",
      nativeLanguageId: "lang_en",
      disabled: false
    },
    {
      firstName: "Ana",
      lastName: "Ruiz",
      email: "admin@example.com",
      passwordHash: await hashPassword("Password123!"),
      role: "admin",
      nativeLanguageId: "lang_es",
      disabled: false
    }
  ];
}

/** Fills a repository with the launch curriculum plus the two demo accounts. */
export async function seedRepository(repo: MemoryRepository): Promise<MemoryRepository> {
  repo.seed({ ...seedContent(), users: await seedUsers() });
  return repo;
}
