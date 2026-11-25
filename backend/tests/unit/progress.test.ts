import { describe, expect, it } from "vitest";
import { completionPercent } from "../../src/utils/progress.js";
import type { ProgressRecord } from "../../src/repo/types.js";

const record = (lessonId: string, status: ProgressRecord["status"]): ProgressRecord => ({
  id: `p_${lessonId}`,
  userId: "u1",
  lessonId,
  status,
  completedAt: status === "completed" ? "2026-11-24T12:00:00.000Z" : null
});

describe("completionPercent", () => {
  it("reports 25 percent when 5 of 20 published lessons are complete", () => {
    const lessons = Array.from({ length: 20 }, (_, i) => `l${i}`);
    const progress = lessons.slice(0, 5).map((id) => record(id, "completed"));

    expect(completionPercent(lessons, progress).percent).toBe(25);
  });

  it("moves the denominator when a lesson is unpublished", () => {
    const lessons = Array.from({ length: 20 }, (_, i) => `l${i}`);
    const progress = lessons.slice(0, 5).map((id) => record(id, "completed"));

    const afterUnpublish = completionPercent(lessons.slice(0, 19), progress);

    expect(afterUnpublish.totalLessons).toBe(19);
    expect(afterUnpublish.completedLessons).toBe(5);
    expect(afterUnpublish.percent).toBe(26.3);
  });

  it("does not count progress on a lesson that is no longer published", () => {
    const progress = [record("l0", "completed"), record("hidden", "completed")];

    const summary = completionPercent(["l0", "l1"], progress);

    expect(summary.completedLessons).toBe(1);
    expect(summary.percent).toBe(50);
  });

  it("separates in-progress work from completed work", () => {
    const summary = completionPercent(["l0", "l1", "l2", "l3"], [record("l0", "completed"), record("l1", "in_progress")]);

    expect(summary).toEqual({ totalLessons: 4, completedLessons: 1, inProgressLessons: 1, percent: 25 });
  });

  it("returns zero rather than NaN for a course with no published lessons", () => {
    const summary = completionPercent([], [record("l0", "completed")]);

    expect(summary).toEqual({ totalLessons: 0, completedLessons: 0, inProgressLessons: 0, percent: 0 });
  });

  it("rounds to one decimal place so a third of a course reads 33.3", () => {
    const progress = [record("l0", "completed")];

    expect(completionPercent(["l0", "l1", "l2"], progress).percent).toBe(33.3);
  });
});
