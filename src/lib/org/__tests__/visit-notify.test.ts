import { describe, expect, it } from "vitest";

import { pickVisitRecipients, visitNotifyCandidateIds } from "@/lib/org/visit-notify";

const members = [
  { id: "bolag", isManaged: true },
  { id: "anna", isManaged: false },
];

describe("pickVisitRecipients", () => {
  it("behåller admins och medlemmar med eget konto", () => {
    expect(pickVisitRecipients({ selectedIds: ["owner", "anna"], roleUserIds: ["owner"], members })).toEqual([
      "owner",
      "anna",
    ]);
  });

  it("släpper hanterade profiler, okända id:n och dubbletter", () => {
    expect(
      pickVisitRecipients({ selectedIds: ["bolag", "lamnat", "owner", "owner"], roleUserIds: ["owner"], members }),
    ).toEqual(["owner"]);
  });
});

describe("visitNotifyCandidateIds", () => {
  it("listar admins först och sedan medlemmar med eget konto", () => {
    expect(visitNotifyCandidateIds({ roleUserIds: ["owner", "anna"], members })).toEqual(["owner", "anna"]);
  });
});
