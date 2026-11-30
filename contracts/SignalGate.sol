// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice Testnet-only signal commitments and single-use simulated actions. No funds or swaps.
contract SignalGate {
    struct Record {
        uint64 registeredAt;
        uint64 validFrom;
        uint64 validUntil;
        bool used;
    }
    mapping(address => mapping(bytes32 => Record)) private records;

    error InvalidWindow();
    error InvalidSignal();
    error AlreadyRegistered();
    error NotRegistered();
    error TooEarly();
    error Expired();
    error AlreadyUsed();

    event SignalCommitted(address indexed provider, bytes32 indexed commitment, uint64 validFrom, uint64 validUntil);
    event SignalUsed(address indexed provider, bytes32 indexed commitment, bytes32 asset, uint8 action);

    function hashSignal(address provider, bytes32 nonce, bytes32 asset, uint8 action, uint64 validFrom, uint64 validUntil)
        public view returns (bytes32)
    {
        return keccak256(abi.encode(block.chainid, address(this), provider, nonce, asset, action, validFrom, validUntil));
    }

    function register(bytes32 commitment, uint64 validFrom, uint64 validUntil) external {
        if (commitment == bytes32(0)) revert InvalidSignal();
        if (validFrom <= block.timestamp || validUntil <= validFrom) revert InvalidWindow();
        if (records[msg.sender][commitment].registeredAt != 0) revert AlreadyRegistered();
        records[msg.sender][commitment] = Record(uint64(block.timestamp), validFrom, validUntil, false);
        emit SignalCommitted(msg.sender, commitment, validFrom, validUntil);
    }

    function consume(bytes32 nonce, bytes32 asset, uint8 action, uint64 validFrom, uint64 validUntil) external {
        if (asset == bytes32(0) || action > 2) revert InvalidSignal();
        bytes32 commitment = hashSignal(msg.sender, nonce, asset, action, validFrom, validUntil);
        Record storage record = records[msg.sender][commitment];
        if (record.registeredAt == 0) revert NotRegistered();
        if (record.validFrom != validFrom || record.validUntil != validUntil) revert InvalidSignal();
        if (record.used) revert AlreadyUsed();
        if (block.timestamp < record.validFrom) revert TooEarly();
        if (block.timestamp > record.validUntil) revert Expired();
        record.used = true;
        emit SignalUsed(msg.sender, commitment, asset, action);
    }

    function getRecord(address provider, bytes32 commitment) external view returns (Record memory) {
        return records[provider][commitment];
    }
}
