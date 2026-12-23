import { freesoundOf, freesoundCredits } from "./soundCredits";
describe("sound credits", () => {
  it("reads a Freesound download's own name", () => {
    expect(freesoundOf("414074__inspectorj__dialogue-pained-yelp-loud-e")).toEqual({ id: "414074", author: "inspectorj", title: "dialogue pained yelp loud e" });
    expect(freesoundOf("88564__movingplaid__staple_gun_02.wav")).toEqual({ id: "88564", author: "movingplaid", title: "staple gun 02" });
    expect(freesoundOf("418556__14fpanskabubik_lukas__ping-pong-hit").author).toBe("14fpanskabubik_lukas");
  });
  it("leaves every other name alone", () => {
    for (const n of ["Punch", "", null, "zapsplat_foley_stick_110398", "VOXReac_Kit Male_05_ESM_HC4"]) expect(freesoundOf(n)).toBe(null);
  });
  it("names each sound once, by author", () => {
    const r = freesoundCredits([{ name: "20__Zed__b" }, { name: "31__amy__a" }, { name: "Punch" }, null, { name: "20__Zed__b" }]);
    expect(r.map((x) => x.id)).toEqual(["31", "20"]);
  });
});
