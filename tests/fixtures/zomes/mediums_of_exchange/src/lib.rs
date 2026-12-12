// Fixture: the type enums of an integrity zome, copied verbatim from a real hApp.

#[derive(Serialize, Deserialize)]
#[serde(tag = "type")]
#[hdk_entry_types]
#[unit_enum(UnitEntryTypes)]
pub enum EntryTypes {
  MediumOfExchange(MediumOfExchange),
}

#[derive(Serialize, Deserialize)]
#[hdk_link_types]
pub enum LinkTypes {
  MediumOfExchangeUpdates,
  AllMediumsOfExchange,

  // For future integration with Requests/Offers if needed
  MediumOfExchangeToRequest,
  RequestToMediumOfExchange,

  MediumOfExchangeToOffer,
  OfferToMediumOfExchange,
}
