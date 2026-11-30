import { expect } from "chai";
import { ethers } from "hardhat";
const time = {
  latest: async () => (await ethers.provider.getBlock("latest"))!.timestamp,
  increaseTo: async (timestamp: number) => {
    await ethers.provider.send("evm_setNextBlockTimestamp", [timestamp]);
    await ethers.provider.send("evm_mine", []);
  },
};
const loadFixture = async <T>(setup: () => Promise<T>): Promise<T> => setup();

describe("SignalGate", () => {
  async function setup() {
    const [alice, bob] = await ethers.getSigners();
    const gate: any = await (await ethers.getContractFactory("SignalGate")).deploy();
    const from = (await time.latest()) + 60;
    const until = from + 300;
    const nonce = ethers.id("sample-one");
    const asset = ethers.encodeBytes32String("BTCUSDT");
    const args = [nonce, asset, 0, from, until] as const;
    const hash = await gate.hashSignal(alice.address, ...args);
    return { gate, alice, bob, from, until, nonce, asset, args, hash };
  }
  it("permits a precommitted signal, emits evidence and prevents reuse", async () => {
    const { gate, alice, from, until, args, hash, asset } = await loadFixture(setup);
    await expect(gate.register(hash, from, until)).to.emit(gate, "SignalCommitted").withArgs(alice.address, hash, from, until);
    await time.increaseTo(from);
    await expect(gate.consume(...args)).to.emit(gate, "SignalUsed").withArgs(alice.address, hash, asset, 0);
    expect((await gate.getRecord(alice.address, hash)).used).to.equal(true);
    await expect(gate.consume(...args)).to.be.revertedWithCustomError(gate, "AlreadyUsed");
  });
  it("rejects unregistered and altered signals", async () => {
    const { gate, from, until, nonce, asset, args, hash } = await loadFixture(setup);
    await expect(gate.consume(...args)).to.be.revertedWithCustomError(gate, "NotRegistered");
    await gate.register(hash, from, until);
    await time.increaseTo(from);
    await expect(gate.consume(nonce, asset, 1, from, until)).to.be.revertedWithCustomError(gate, "NotRegistered");
    await expect(gate.consume(ethers.id("other"), asset, 0, from, until)).to.be.revertedWithCustomError(gate, "NotRegistered");
  });
  it("rejects early and expired use", async () => {
    const { gate, from, until, args, hash } = await loadFixture(setup);
    await gate.register(hash, from, until);
    await expect(gate.consume(...args)).to.be.revertedWithCustomError(gate, "TooEarly");
    await time.increaseTo(until + 1);
    await expect(gate.consume(...args)).to.be.revertedWithCustomError(gate, "Expired");
  });
  it("isolates providers, including copied commitments", async () => {
    const { gate, alice, bob, from, until, args, hash } = await loadFixture(setup);
    // A copied hash in Bob's namespace cannot squat on Alice's registration.
    await gate.connect(bob).register(hash, from, until);
    await gate.register(hash, from, until);
    const bobHash = await gate.hashSignal(bob.address, ...args);
    await gate.connect(bob).register(bobHash, from, until);
    await time.increaseTo(from);
    await gate.connect(bob).consume(...args);
    expect((await gate.getRecord(alice.address, hash)).used).to.equal(false);
    await gate.consume(...args);
    expect((await gate.getRecord(bob.address, bobHash)).used).to.equal(true);
  });
  it("rejects wrong-account use without that account's own registration", async () => {
    const { gate, bob, from, until, args, hash } = await loadFixture(setup);
    await gate.register(hash, from, until);
    await time.increaseTo(from);
    await expect(gate.connect(bob).consume(...args)).to.be.revertedWithCustomError(gate, "NotRegistered");
  });
  it("binds the contract and all time fields into the commitment", async () => {
    const { gate, alice, from, until, nonce, asset, args, hash } = await loadFixture(setup);
    const other: any = await (await ethers.getContractFactory("SignalGate")).deploy();
    expect(await other.hashSignal(alice.address, ...args)).not.to.equal(hash);
    await gate.register(hash, from, until);
    await time.increaseTo(from);
    await expect(gate.consume(nonce, asset, 0, from, until + 1)).to.be.revertedWithCustomError(gate, "NotRegistered");
  });
  it("rejects late registration, invalid windows, zero hashes and duplicates", async () => {
    const { gate, from, until, hash } = await loadFixture(setup);
    await expect(gate.register(ethers.ZeroHash, from, until)).to.be.revertedWithCustomError(gate, "InvalidSignal");
    await expect(gate.register(hash, from, from)).to.be.revertedWithCustomError(gate, "InvalidWindow");
    await gate.register(hash, from, until);
    await expect(gate.register(hash, from, until)).to.be.revertedWithCustomError(gate, "AlreadyRegistered");
    await time.increaseTo(from);
    await expect(gate.register(ethers.id("late"), from, until)).to.be.revertedWithCustomError(gate, "InvalidWindow");
  });
  it("accepts use exactly at each time-window boundary", async () => {
    const { gate, from, until, nonce, asset, args, hash } = await loadFixture(setup);
    await gate.register(hash, from, until);
    const secondNonce = ethers.id("second-boundary");
    const secondHash = await gate.hashSignal((await ethers.getSigners())[0].address, secondNonce, asset, 0, from, until);
    await gate.register(secondHash, from, until);
    await ethers.provider.send("evm_setNextBlockTimestamp", [from]);
    await expect(gate.consume(...args)).to.emit(gate, "SignalUsed");
    await ethers.provider.send("evm_setNextBlockTimestamp", [until]);
    await expect(gate.consume(secondNonce, asset, 0, from, until)).to.emit(gate, "SignalUsed");
  });
  it("rejects invalid actions and empty assets even when committed", async () => {
    const { gate, alice, from, until, nonce, asset } = await loadFixture(setup);
    for (const [badAsset, badAction] of [[ethers.ZeroHash, 0], [asset, 3]] as const) {
      const hash = await gate.hashSignal(alice.address, nonce, badAsset, badAction, from, until);
      await gate.register(hash, from, until);
      await expect(gate.consume(nonce, badAsset, badAction, from, until)).to.be.revertedWithCustomError(gate, "InvalidSignal");
    }
  });
});
