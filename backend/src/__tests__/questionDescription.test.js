const request = require("supertest");
const app = require("../app");
const db = require("../models");
const { generateToken } = require("../utils/jwtUtils");

// a blank-looking description from the rich text editor arrives as
// "&nbsp;"-filled markup, so these cover that as well as plain spaces
const BLANK_DESCRIPTIONS = ["   ", "<p>&nbsp;</p>", "<div>&nbsp; &nbsp;</div><br>"];

describe("question description - blank content is rejected", () => {
  let author, question, authorToken;

  beforeAll(async () => {
    const stamp = Date.now();
    author = await db.User.create({ email: `blank-desc-author-${stamp}@test.local`, display_name: "Blank Desc Author" });
    question = await db.Question.create({
      user_id: author.id,
      title: "Question with a real description",
      description: "<p>Original details</p>",
    });
    authorToken = generateToken({ id: author.id });
  });

  afterAll(async () => {
    await db.Question.destroy({ where: { user_id: author.id } });
    await db.User.destroy({ where: { id: author.id } });
    await db.sequelize.close();
  });

  it.each(BLANK_DESCRIPTIONS)("rejects creating a question with description %j", async (description) => {
    const res = await request(app)
      .post("/api/questions")
      .set("Authorization", `Bearer ${authorToken}`)
      .send({ title: "Blank description test", description });

    expect(res.status).toBe(400);
    expect(await db.Question.count({ where: { user_id: author.id, title: "Blank description test" } })).toBe(0);
  });

  it("rejects editing a question's description down to only spaces", async () => {
    const res = await request(app)
      .put(`/api/questions/${question.id}`)
      .set("Authorization", `Bearer ${authorToken}`)
      .send({ title: question.title, description: "<p>&nbsp;</p>" });

    expect(res.status).toBe(400);
    await question.reload();
    expect(question.description).toBe("<p>Original details</p>");
  });

  it("still creates a question when the description has real text", async () => {
    const res = await request(app)
      .post("/api/questions")
      .set("Authorization", `Bearer ${authorToken}`)
      .send({ title: "Real description test", description: "<p>Some&nbsp;details</p>" });

    expect(res.status).toBe(201);
  });
});
