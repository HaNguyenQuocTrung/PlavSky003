import { describe, expect, it } from "vitest";
import { createClassroomActions } from "../../src/context/demo/classroomDomain";

function setup(role = "Teacher") {
  let state = {
    profile: { role, email: "teacher@example.test" },
    classrooms: [{
      id: "class-1", teacherEmail: "teacher@example.test", name: "Original",
      subject: "Math", gradeLevel: "Grade 8", description: "Old description",
      status: "active", members: [], joinRequests: [], invitations: [],
    }],
  };
  const setState = (update) => {
    state = typeof update === "function" ? update(state) : update;
  };
  return { getState: () => state, actions: createClassroomActions({ state, setState, persistenceStatus: "ready" }) };
}

describe("teacher classroom editing", () => {
  it("updates classroom details and status in workspace state", () => {
    const { getState, actions } = setup();
    expect(actions.updateClassroom("class-1", {
      name: "Updated class", subject: "Mathematics", gradeLevel: "Grade 9",
      description: "New description", status: "archived",
    })).toEqual({ success: true });
    expect(getState().classrooms[0]).toMatchObject({
      name: "Updated class", subject: "Mathematics", gradeLevel: "Grade 9",
      description: "New description", status: "archived",
    });
    expect(getState().classrooms[0].updatedAt).toBeTruthy();
  });

  it("allows an empty description but requires the core classroom fields", () => {
    const { getState, actions } = setup();
    expect(actions.updateClassroom("class-1", {
      name: "Updated class", subject: "Math", gradeLevel: "Grade 8", description: "",
    })).toEqual({ success: true });
    expect(getState().classrooms[0].description).toBe("");
    expect(actions.updateClassroom("class-1", { name: "", subject: "Math", gradeLevel: "Grade 8" }).error).toMatch(/class name/i);
  });

  it("prevents non-teachers and owners from editing classrooms", () => {
    const student = setup("Student");
    expect(student.actions.updateClassroom("class-1", { name: "No", subject: "Math", gradeLevel: "8" }).error).toMatch(/Only Teachers/);
    const { actions } = setup();
    expect(actions.updateClassroom("another-teacher-class", { name: "No", subject: "Math", gradeLevel: "8" }).error).toMatch(/not available/);
  });
});
