// Fixture: the type enums of an integrity zome, copied verbatim from a real hApp.

#[derive(Serialize, Deserialize)]
#[serde(tag = "type")]
#[hdk_entry_types]
#[unit_enum(UnitEntryTypes)]
pub enum EntryTypes {
  ServiceType(ServiceType),
}

#[derive(Serialize, Deserialize)]
#[hdk_link_types]
pub enum LinkTypes {
  ServiceTypeUpdates,
  AllServiceTypes,

  // Requests
  ServiceTypeToRequest,
  RequestToServiceType,

  // Offers
  ServiceTypeToOffer,
  OfferToServiceType,

  // Users
  ServiceTypeToUser,
  UserToServiceType,
}
