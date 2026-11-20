import { getClassrooms, isStudentAssignmentMember } from "./classroomDomain";
import { calculateAssignmentScore } from "../../services/gradingService";

export const getQuestionBank = (state) =>
  Array.isArray(state.questionBank) ? state.questionBank : [];

export const getAssignments = (state) =>
  Array.isArray(state.assignments) ? state.assignments : [];

export const getAssignmentSubmissions = (state) =>
  Array.isArray(state.assignmentSubmissions) ? state.assignmentSubmissions : [];

const questionTypes = ["Multiple Choice", "True / False", "Short Answer"];

const questionDifficulties = ["Easy", "Medium", "Hard"];

export function validateQuestion(question) {
  if (!question || typeof question !== "object")
    return { error: "Enter valid question details." };
  const choices =
    question.type === "True / False"
      ? ["True", "False"]
      : Array.isArray(question.choices)
        ? question.choices.map((choice) => String(choice).trim()).filter(Boolean)
        : [];
  const correctAnswer =
    typeof question.correctAnswer === "string"
      ? question.correctAnswer.trim()
      : "";
  if (!questionTypes.includes(question.type))
    return { error: "Choose a supported question type." };
  if (typeof question.question !== "string" || !question.question.trim())
    return { error: "Enter the question text." };
  if (typeof question.topic !== "string" || !question.topic.trim())
    return { error: "Enter a topic." };
  if (typeof question.subject !== "string" || !question.subject.trim())
    return { error: "Enter a subject or programming language." };
  if (!questionDifficulties.includes(question.difficulty))
    return { error: "Choose Easy, Medium, or Hard difficulty." };
  if (question.type === "Multiple Choice") {
    if (choices.length < 4)
      return { error: "Multiple choice questions need at least four distinct options." };
    if (new Set(choices.map((choice) => choice.toLowerCase())).size !== choices.length)
      return { error: "Multiple choice options must be unique." };
    if (!choices.includes(correctAnswer))
      return { error: "Select a correct answer from the options." };
  } else if (question.type === "True / False") {
    if (!["True", "False"].includes(correctAnswer))
      return { error: "Choose True or False as the correct answer." };
  } else if (!correctAnswer) {
    return { error: "Enter an accepted short answer." };
  }
  const tags = Array.isArray(question.tags)
    ? question.tags.map((tag) => String(tag).trim()).filter(Boolean)
    : [];
  return {
    value: {
      type: question.type,
      question: question.question.trim(),
      choices: question.type === "Short Answer" ? [] : choices,
      correctAnswer,
      explanation: String(question.explanation || "").trim(),
      subject: question.subject.trim(),
      level: String(question.level || "").trim(),
      topic: question.topic.trim(),
      difficulty: question.difficulty,
      tags: [...new Set(tags)],
    },
  };
}

export function createQuestionId() {
  return (
    globalThis.crypto?.randomUUID?.() ||
    `question-${Date.now()}-${Math.random().toString(36).slice(2)}`
  );
}

export function snapshotAssignmentQuestion(question, points) {
  return {
    questionId: question.id,
    type: question.type,
    question: question.question,
    choices: [...(question.choices || [])],
    correctAnswer: question.correctAnswer,
    explanation: question.explanation || "",
    subject: question.subject,
    level: question.level || "",
    topic: question.topic,
    difficulty: question.difficulty,
    tags: [...(question.tags || [])],
    points,
  };
}

export { calculateAssignmentScore };

export function studentSubmissionView(submission) {
  if (!submission) return null;
  const { questionSnapshots, ...safeSubmission } = submission;
  return {
    ...safeSubmission,
    questions: (questionSnapshots || []).map(
      ({ correctAnswer, explanation, ...question }) => question,
    ),
  };
}

export function createAssessmentActions({ state, setState, persistenceStatus }) {
  const createBankQuestion = (question) => {
    if (persistenceStatus !== "ready")
      return { error: "Question Bank storage is not ready. Try again shortly." };
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can create Question Bank records." };
    const validated = validateQuestion(question);
    if (validated.error) return validated;
    const now = new Date().toISOString();
    const record = {
      id: createQuestionId(),
      ...validated.value,
      creator: {
        email: state.profile.email.trim().toLowerCase(),
        name: state.profile.name || "",
      },
      createdAt: now,
      updatedAt: now,
      archived: false,
      archivedAt: null,
    };
    setState((current) => ({
      ...current,
      questionBank: [...getQuestionBank(current), record],
    }));
    return { success: true, question: record };
  };

  const updateBankQuestion = (questionId, changes) => {
    if (persistenceStatus !== "ready")
      return { error: "Question Bank storage is not ready. Try again shortly." };
    const role = state.profile.role;
    const email = state.profile.email?.trim().toLowerCase();
    if (
      state.authenticated !== true ||
      !["Teacher", "Admin"].includes(role)
    )
      return { error: "Only Teachers and Admins can edit Question Bank records." };
    const existing = getQuestionBank(state).find(
      (question) => question.id === questionId,
    );
    if (!existing)
      return { error: "This Question Bank record is unavailable." };
    if (role === "Teacher" && existing.creator?.email !== email)
      return { error: "Teachers can edit only questions they own." };
    const validated = validateQuestion(changes);
    if (validated.error) return validated;
    const updatedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      questionBank: getQuestionBank(current).map((question) =>
        question.id === questionId
          ? { ...question, ...validated.value, updatedAt }
          : question,
      ),
      ...(role === "Admin" ? { adminActivity: [{ id: createQuestionId(), action: "question_updated", recordType: "question", recordId: questionId, summary: `Updated Question Bank question ${questionId}`, actorEmail: email, actorName: state.profile.name || email, timestamp: updatedAt }, ...(Array.isArray(current.adminActivity) ? current.adminActivity : [])].slice(0, 500) } : {}),
    }));
    return { success: true };
  };

  const setBankQuestionArchived = (questionId, archived) => {
    if (persistenceStatus !== "ready")
      return { error: "Question Bank storage is not ready. Try again shortly." };
    const role = state.profile.role;
    const email = state.profile.email?.trim().toLowerCase();
    if (
      state.authenticated !== true ||
      !["Teacher", "Admin"].includes(role)
    )
      return { error: "Only Teachers and Admins can archive Question Bank records." };
    if (typeof archived !== "boolean")
      return { error: "Choose whether to archive or restore the question." };
    const existing = getQuestionBank(state).find(
      (question) => question.id === questionId,
    );
    if (!existing)
      return { error: "This Question Bank record is unavailable." };
    if (role === "Teacher" && existing.creator?.email !== email)
      return { error: "Teachers can manage only questions they own." };
    const updatedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      questionBank: getQuestionBank(current).map((question) =>
        question.id === questionId
          ? {
              ...question,
              archived,
              archivedAt: archived ? updatedAt : null,
              updatedAt,
            }
          : question,
      ),
      ...(role === "Admin" ? { adminActivity: [{ id: createQuestionId(), action: archived ? "question_archived" : "question_restored", recordType: "question", recordId: questionId, summary: `${archived ? "Archived" : "Restored"} Question Bank question ${questionId}`, actorEmail: email, actorName: state.profile.name || email, timestamp: updatedAt }, ...(Array.isArray(current.adminActivity) ? current.adminActivity : [])].slice(0, 500) } : {}),
    }));
    return { success: true };
  };

  const getAssignmentsForCurrentUser = () => {
    if (state.authenticated !== true) return [];
    const role = state.profile.role;
    const email = state.profile.email?.trim().toLowerCase();
    if (role === "Teacher")
      return getAssignments(state).filter(
        (assignment) => assignment.teacherEmail === email,
      );
    if (role !== "Student") return [];
    return getAssignments(state)
      .filter(
        (assignment) =>
          ["published", "archived"].includes(assignment.status) &&
          (assignment.status === "published" ||
            getAssignmentSubmissions(state).some(
              (submission) =>
                submission.assignmentId === assignment.id &&
                submission.studentEmail === email &&
                submission.status !== "in_progress",
            )) &&
          isStudentAssignmentMember(state, assignment, email),
      )
      .map((assignment) => ({
        ...assignment,
        questions: assignment.questions.map(
          ({ correctAnswer, explanation, ...question }) => question,
        ),
      }));
  };

  const getAssignmentForCurrentUser = (assignmentId) => {
    const assignment = getAssignments(state).find(
      (item) => item.id === assignmentId,
    );
    if (!assignment || state.authenticated !== true) return null;
    const email = state.profile.email?.trim().toLowerCase();
    if (
      state.profile.role === "Teacher" &&
      assignment.teacherEmail === email
    )
      return assignment;
    if (
      state.profile.role === "Student" &&
      ["published", "archived"].includes(assignment.status) &&
      isStudentAssignmentMember(state, assignment, email) &&
      (assignment.status === "published" ||
        getAssignmentSubmissions(state).some(
          (submission) =>
            submission.assignmentId === assignment.id &&
            submission.studentEmail === email &&
            submission.status !== "in_progress",
        ))
    )
      return {
        ...assignment,
        questions: assignment.questions.map(
          ({ correctAnswer, explanation, ...question }) => question,
        ),
      };
    return null;
  };

  const getStudentAssignmentSubmission = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Student"
    )
      return null;
    const studentEmail = state.profile.email.trim().toLowerCase();
    const submission = getAssignmentSubmissions(state).find(
      (item) =>
        item.assignmentId === assignmentId &&
        item.studentEmail === studentEmail,
    );
    if (!submission) return null;
    return studentSubmissionView(submission);
  };

  const getTeacherAssignmentSubmissions = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return [];
    const email = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) => item.id === assignmentId && item.teacherEmail === email,
    );
    if (!assignment) return [];
    return getAssignmentSubmissions(state)
      .filter((item) => item.assignmentId === assignmentId)
      .map((submission) => {
        return {
          ...submission,
          questions: submission.questionSnapshots.map((question) => ({
            ...question,
          })),
        };
      });
  };

  const createAssignment = (details) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can create assignments." };
    if (persistenceStatus !== "ready")
      return { error: "Assignment storage is not ready. Try again shortly." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const classroom = getClassrooms(state).find(
      (item) =>
        item.id === details.classId &&
        item.teacherEmail === teacherEmail &&
        item.status === "active",
    );
    if (!classroom)
      return { error: "Choose an active class that you own." };
    if (!details.title?.trim() || !details.instructions?.trim())
      return { error: "Enter an assignment title and instructions." };
    const startDate = new Date(details.startDate);
    const dueDate = new Date(details.dueDate);
    if (
      !details.startDate ||
      !details.dueDate ||
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(dueDate.getTime()) ||
      dueDate.getTime() < startDate.getTime()
    )
      return { error: "Choose valid start and due dates; due date must not precede the start." };
    if (
      !Array.isArray(details.questionSelections) ||
      details.questionSelections.length === 0
    )
      return { error: "Select at least one active Question Bank question." };
    const bank = getQuestionBank(state);
    const seenQuestionIds = new Set();
    const questions = [];
    for (const selection of details.questionSelections) {
      if (seenQuestionIds.has(selection.questionId))
        return { error: "Each question may be selected only once." };
      seenQuestionIds.add(selection.questionId);
      const source = bank.find(
        (question) =>
          question.id === selection.questionId &&
          question.archived !== true,
      );
      if (!source)
        return { error: "A selected question is unavailable or archived." };
      if (!Number.isFinite(selection.points) || selection.points <= 0)
        return { error: "Each question must have a positive point value." };
      questions.push(snapshotAssignmentQuestion(source, selection.points));
    }
    const now = new Date().toISOString();
    const assignment = {
      id: createQuestionId(),
      teacherEmail,
      classId: classroom.id,
      className: classroom.name,
      title: details.title.trim(),
      instructions: details.instructions.trim(),
      questions,
      totalPoints: questions.reduce((total, question) => total + question.points, 0),
      startDate: startDate.toISOString(),
      dueDate: dueDate.toISOString(),
      allowLateSubmissions: details.allowLateSubmissions === true,
      status: "draft",
      createdAt: now,
      updatedAt: now,
      publishedAt: null,
      archivedAt: null,
    };
    setState((current) => ({
      ...current,
      assignments: [...getAssignments(current), assignment],
    }));
    return { success: true, assignment };
  };

  const updateAssignment = (assignmentId, details) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can edit assignments." };
    if (persistenceStatus !== "ready")
      return { error: "Assignment storage is not ready. Try again shortly." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const existing = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        item.teacherEmail === teacherEmail &&
        item.status !== "archived",
    );
    if (!existing) return { error: "This assignment is not available to edit." };
    const classroom = getClassrooms(state).find(
      (item) =>
        item.id === details.classId &&
        item.teacherEmail === teacherEmail,
    );
    if (!classroom)
      return { error: "Choose a class that you own." };
    if (!details.title?.trim() || !details.instructions?.trim())
      return { error: "Enter an assignment title and instructions." };
    const startDate = new Date(details.startDate);
    const dueDate = new Date(details.dueDate);
    if (
      !details.startDate ||
      !details.dueDate ||
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(dueDate.getTime()) ||
      dueDate.getTime() < startDate.getTime()
    )
      return { error: "Choose valid start and due dates; due date must not precede the start." };
    if (
      !Array.isArray(details.questionSelections) ||
      details.questionSelections.length === 0
    )
      return { error: "Select at least one active Question Bank question." };
    const bank = getQuestionBank(state);
    const seenQuestionIds = new Set();
    const questions = [];
    for (const selection of details.questionSelections) {
      if (seenQuestionIds.has(selection.questionId))
        return { error: "Each question may be selected only once." };
      seenQuestionIds.add(selection.questionId);
      const source = bank.find(
        (question) =>
          question.id === selection.questionId &&
          question.archived !== true,
      );
      const previousSnapshot = existing.questions.find(
        (question) => question.questionId === selection.questionId,
      );
      if (!source && !previousSnapshot)
        return { error: "A selected question is unavailable or archived." };
      if (!Number.isFinite(selection.points) || selection.points <= 0)
        return { error: "Each question must have a positive point value." };
      questions.push(
        source
          ? snapshotAssignmentQuestion(source, selection.points)
          : { ...previousSnapshot, points: selection.points },
      );
    }
    if (
      existing.status === "published" &&
      existing.classId !== classroom.id &&
      getAssignmentSubmissions(state).some(
        (submission) => submission.assignmentId === assignmentId,
      )
    )
      return {
        error: "The class cannot be changed after students have started this assignment.",
      };
    const hasSubmissions = getAssignmentSubmissions(state).some(
      (submission) => submission.assignmentId === assignmentId,
    );
    if (
      hasSubmissions &&
      JSON.stringify(questions) !== JSON.stringify(existing.questions)
    )
      return {
        error: "Question snapshots and points cannot be changed after students have started this assignment.",
      };
    const updatedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignments: getAssignments(current).map((item) =>
        item.id === assignmentId && item.teacherEmail === teacherEmail
          ? {
              ...item,
              classId: classroom.id,
              className: classroom.name,
              title: details.title.trim(),
              instructions: details.instructions.trim(),
              questions,
              totalPoints: questions.reduce(
                (total, question) => total + question.points,
                0,
              ),
              startDate: startDate.toISOString(),
              dueDate: dueDate.toISOString(),
              allowLateSubmissions: details.allowLateSubmissions === true,
              updatedAt,
            }
          : item,
      ),
    }));
    return { success: true };
  };

  const publishAssignment = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can publish assignments." };
    if (persistenceStatus !== "ready")
      return { error: "Assignment storage is not ready. Try again shortly." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        item.teacherEmail === teacherEmail &&
        item.status !== "archived",
    );
    if (!assignment) return { error: "This assignment is not available to publish." };
    if (!assignment.questions.length || !assignment.totalPoints)
      return { error: "Add at least one scored question before publishing." };
    if (
      !getClassrooms(state).some(
        (classroom) =>
          classroom.id === assignment.classId &&
          classroom.teacherEmail === teacherEmail &&
          classroom.status === "active",
      )
    )
      return { error: "Assignments can only be published to an active class you own." };
    const now = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignments: getAssignments(current).map((item) =>
        item.id === assignmentId && item.teacherEmail === teacherEmail
          ? {
              ...item,
              status: "published",
              publishedAt: item.publishedAt || now,
              updatedAt: now,
            }
          : item,
      ),
    }));
    return { success: true };
  };

  const archiveAssignment = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can archive assignments." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        item.teacherEmail === teacherEmail &&
        item.status !== "archived",
    );
    if (!assignment) return { error: "This assignment is not available to archive." };
    const now = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignments: getAssignments(current).map((item) =>
        item.id === assignmentId && item.teacherEmail === teacherEmail
          ? {
              ...item,
              status: "archived",
                archivedFromStatus: item.status,
                archivedAt: now,
                updatedAt: now,
            }
          : item,
      ),
    }));
    return { success: true };
  };

  const startStudentAssignment = (assignmentId) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Student"
    )
      return { error: "Only Students can start assignments." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        ["published", "archived"].includes(item.status) &&
        isStudentAssignmentMember(state, item, studentEmail),
    );
    if (!assignment) return { error: "This assignment is not available to you." };
    const existing = getAssignmentSubmissions(state).find(
      (item) =>
        item.assignmentId === assignmentId &&
        item.studentEmail === studentEmail,
    );
    if (existing) return { success: true, submission: studentSubmissionView(existing) };
    const startDate = new Date(assignment.startDate).getTime();
    if (Date.now() < startDate)
      return { error: "This assignment is not open yet." };
    if (assignment.status !== "published")
      return { error: "This archived assignment is no longer available to start." };
    if (
      !assignment.allowLateSubmissions &&
      Date.now() > new Date(assignment.dueDate).getTime()
    )
      return { error: "The deadline for this assignment has passed." };
    const now = new Date().toISOString();
    const submission = {
      id: `${assignmentId}:${studentEmail}`,
      assignmentId,
      studentEmail,
      status: "in_progress",
      answers: {},
      questionSnapshots: assignment.questions.map((question) => ({ ...question })),
      autoScore: 0,
      score: null,
      totalPoints: assignment.totalPoints,
      feedback: "",
      manualGrades: {},
      startedAt: now,
      updatedAt: now,
      submittedAt: null,
      gradedAt: null,
    };
    setState((current) => {
      const currentSubmissions = getAssignmentSubmissions(current);
      if (
        currentSubmissions.some(
          (item) =>
            item.assignmentId === assignmentId &&
            item.studentEmail === studentEmail,
        )
      )
        return current;
      return {
        ...current,
        assignmentSubmissions: [...currentSubmissions, submission],
      };
    });
    return { success: true, submission: studentSubmissionView(submission) };
  };

  const saveStudentAssignmentProgress = (assignmentId, answers) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Student"
    )
      return { error: "Only Students can save assignment progress." };
    if (!answers || typeof answers !== "object" || Array.isArray(answers))
      return { error: "Assignment answers are invalid." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        ["published", "archived"].includes(item.status) &&
        isStudentAssignmentMember(state, item, studentEmail),
    );
    const submission = getAssignmentSubmissions(state).find(
      (item) =>
        item.assignmentId === assignmentId &&
        item.studentEmail === studentEmail &&
        item.status === "in_progress",
    );
    if (!assignment || !submission)
      return { error: "Start this assignment before saving progress." };
    if (assignment.status !== "published" && !submission.submittedAt)
      return { error: "This archived assignment no longer accepts new work." };
    if (!assignment.allowLateSubmissions && Date.now() > new Date(assignment.dueDate).getTime())
      return { error: "The deadline has passed. This assignment does not allow further changes." };
    const validIds = new Set(submission.questionSnapshots.map((item) => item.questionId));
    if (Object.keys(answers).some((questionId) => !validIds.has(questionId)))
      return { error: "Answers include an unavailable question." };
    const sanitizedAnswers = Object.fromEntries(
      Object.entries(answers).map(([questionId, answer]) => [
        questionId,
        typeof answer === "string" ? answer.slice(0, 5000) : "",
      ]),
    );
    const updatedAt = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignmentSubmissions: getAssignmentSubmissions(current).map((item) =>
        item.id === submission.id
          ? { ...item, answers: sanitizedAnswers, updatedAt }
          : item,
      ),
    }));
    return { success: true };
  };

  const submitStudentAssignment = (assignmentId, answers) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Student"
    )
      return { error: "Only Students can submit assignments." };
    if (!answers || typeof answers !== "object" || Array.isArray(answers))
      return { error: "Assignment answers are invalid." };
    const studentEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId &&
        ["published", "archived"].includes(item.status) &&
        isStudentAssignmentMember(state, item, studentEmail),
    );
    const submission = getAssignmentSubmissions(state).find(
      (item) =>
        item.assignmentId === assignmentId &&
        item.studentEmail === studentEmail &&
        item.status === "in_progress",
    );
    if (!assignment || !submission)
      return { error: "Start this assignment before submitting." };
    if (assignment.status !== "published")
      return { error: "This archived assignment no longer accepts submissions." };
    if (
      !assignment.allowLateSubmissions &&
      Date.now() > new Date(assignment.dueDate).getTime()
    )
      return { error: "The deadline has passed. This assignment does not allow late submissions." };
    const snapshots = submission.questionSnapshots;
    const missingAnswer = snapshots.find(
      (question) =>
        typeof answers[question.questionId] !== "string" ||
        !answers[question.questionId].trim(),
    );
    if (missingAnswer)
      return { error: "Answer every question before submitting." };
    const sanitizedAnswers = Object.fromEntries(
      snapshots.map((question) => [
        question.questionId,
        answers[question.questionId].slice(0, 5000),
      ]),
    );
    for (const question of snapshots) {
      if (
        question.type === "Multiple Choice" &&
        !question.choices.includes(sanitizedAnswers[question.questionId])
      )
        return { error: "Choose one of the available options for every multiple-choice question." };
      if (
        question.type === "True / False" &&
        !["True", "False"].includes(sanitizedAnswers[question.questionId])
      )
        return { error: "Choose True or False for every true/false question." };
    }
    const autoScore = calculateAssignmentScore(snapshots, sanitizedAnswers);
    const hasShortAnswer = snapshots.some(
      (question) => question.type === "Short Answer",
    );
    const now = new Date().toISOString();
    const updated = {
      ...submission,
      answers: sanitizedAnswers,
      autoScore,
      score: hasShortAnswer ? null : autoScore,
      status: hasShortAnswer ? "submitted" : "graded",
      submittedAt: now,
      gradedAt: hasShortAnswer ? null : now,
      updatedAt: now,
    };
    setState((current) => ({
      ...current,
      assignmentSubmissions: getAssignmentSubmissions(current).map((item) =>
        item.id === submission.id ? updated : item,
      ),
    }));
    return { success: true, submission: studentSubmissionView(updated) };
  };

  const gradeAssignmentSubmission = (
    assignmentId,
    submissionId,
    grades,
    feedback,
  ) => {
    if (
      state.authenticated !== true ||
      state.profile.role !== "Teacher"
    )
      return { error: "Only Teachers can grade assignment submissions." };
    const teacherEmail = state.profile.email.trim().toLowerCase();
    const assignment = getAssignments(state).find(
      (item) =>
        item.id === assignmentId && item.teacherEmail === teacherEmail,
    );
    const submission = getAssignmentSubmissions(state).find(
      (item) =>
        item.id === submissionId &&
        item.assignmentId === assignmentId &&
        ["submitted", "graded"].includes(item.status),
    );
    if (!assignment || !submission)
      return { error: "This submission is not available to grade." };
    if (!grades || typeof grades !== "object" || Array.isArray(grades))
      return { error: "Enter valid marks for short-answer questions." };
    const manualQuestions = submission.questionSnapshots.filter(
      (question) => question.type === "Short Answer",
    );
    const manualGrades = { ...submission.manualGrades };
    for (const [questionId, grade] of Object.entries(grades)) {
      const question = manualQuestions.find(
        (item) => item.questionId === questionId,
      );
      if (!question)
        return { error: "Only short-answer questions can be graded manually." };
      if (
        !grade ||
        !Number.isFinite(grade.score) ||
        grade.score < 0 ||
        grade.score > question.points
      )
        return { error: `Marks must be between 0 and ${question.points}.` };
      manualGrades[questionId] = {
        score: grade.score,
        feedback: String(grade.feedback || "").trim().slice(0, 2000),
      };
    }
    const hasAllManualGrades = manualQuestions.every(
      (question) => Number.isFinite(manualGrades[question.questionId]?.score),
    );
    const score = calculateAssignmentScore(
      submission.questionSnapshots,
      submission.answers,
      manualGrades,
    );
    const now = new Date().toISOString();
    setState((current) => ({
      ...current,
      assignmentSubmissions: getAssignmentSubmissions(current).map((item) =>
        item.id === submissionId
          ? {
              ...item,
              manualGrades,
              score,
              feedback: String(feedback || "").trim().slice(0, 5000),
              status: hasAllManualGrades ? "graded" : "submitted",
              gradedAt: hasAllManualGrades ? now : null,
              updatedAt: now,
            }
          : item,
      ),
    }));
    return { success: true };
  };
  return { createBankQuestion, updateBankQuestion, setBankQuestionArchived, getAssignmentsForCurrentUser, getAssignmentForCurrentUser, getStudentAssignmentSubmission, getTeacherAssignmentSubmissions, createAssignment, updateAssignment, publishAssignment, archiveAssignment, startStudentAssignment, saveStudentAssignmentProgress, submitStudentAssignment, gradeAssignmentSubmission };
}
