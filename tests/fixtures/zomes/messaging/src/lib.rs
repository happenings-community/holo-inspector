// Fixture: the type enums of an integrity zome, copied verbatim from a real hApp.

#[derive(Serialize, Deserialize)]
#[serde(tag = "type")]
#[hdk_entry_types]
#[unit_enum(UnitEntryTypes)]
pub enum EntryTypes {
  EncryptedMessage(EncryptedMessage),
}

#[derive(Serialize, Deserialize)]
#[hdk_link_types]
pub enum LinkTypes {
  /// Recipient's `AgentPubKey` -> the `ActionHash` of an `EncryptedMessage`.
  ///
  /// The target is an action hash rather than an entry hash on purpose. Validation
  /// has to prove the link's author is the message's author, and reading wants the
  /// message's timestamp; the action carries both, an entry hash carries neither.
  Inbox,
}
