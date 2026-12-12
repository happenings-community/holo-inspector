// Fixture: the type enums of an integrity zome, copied verbatim from a real hApp.

#[derive(Serialize, Deserialize)]
#[serde(tag = "type")]
#[hdk_entry_types]
#[unit_enum(UnitEntryTypes)]
pub enum EntryTypes {
  /// A moderation/lifecycle status entry for a network entity.
  Status(Status),

  /// One agent holding one role in one scope, and what authorised it: the
  /// chain of grants. `utils::grants` has the type; this zome
  /// registers it, at the index `utils::grants::ROLE_GRANT_ENTRY_INDEX`.
  RoleGrant(RoleGrant),

  /// A grant withdrawn. The grant and the acts made under it stand.
  RoleRevocation(RoleRevocation),
}

#[derive(Serialize, Deserialize)]
#[hdk_link_types]
pub enum LinkTypes {
  /// Index link from a path (`"{entity}.administrators"`) to the original action hash of
  /// an administrator entity. Enables listing all administrators for a given entity type.
  AllAdministrators,

  /// Index link from an agent's public key to the `"{entity}.administrators"` path entry hash.
  /// A roster index for listing. Whether an agent administers is asked of the grants
  /// (`can`), not of this link.
  AgentAdministrators,

  /// Update-chain link from a status entry's original action hash to the action hash of its
  /// next revision. Forms a linked-list of status revisions for audit history.
  StatusUpdates,

  /// Index link from the `"{entity}.status"` path entry hash to a status action hash.
  /// Enables listing all status entries ever created for a given entity type.
  AllStatuses,

  /// Direct link from an entity's original action hash to its current status action hash.
  /// Enables `O(1)` lookup of an entity's active status without traversing all revisions.
  EntityStatus,

  /// Index link from the `"{entity}.status.accepted"` path entry hash to an entity's original
  /// action hash. Enables listing all currently accepted entities of a given type.
  AcceptedEntity,

  // New variants are appended, never inserted. Link type discriminants are positional,
  // so inserting one renumbers every variant after it and orphans existing links.
  /// Index link from a holder's public key to one of their grants; the tag carries the
  /// grant's hash. What `can` reads.
  AgentGrants,

  /// Index link from the `"grants.{role}"` path to a grant, for listing every grant of a
  /// role. The tag carries the grant's hash.
  AllGrants,

  /// Index link from a grant to a revocation of it. `can` treats a grant with one as
  /// withdrawn.
  GrantRevocations,
}
