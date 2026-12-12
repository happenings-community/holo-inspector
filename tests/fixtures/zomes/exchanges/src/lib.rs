// Fixture: the type enums of an integrity zome, copied verbatim from a real hApp.

#[derive(Serialize, Deserialize)]
#[serde(tag = "type")]
#[hdk_entry_types]
#[unit_enum(UnitEntryTypes)]
pub enum EntryTypes {
  Interest(Interest),
  Agreement(Agreement),
  Response(Response),
  Completion(Completion),
  Review(Review),
  Cancellation(Cancellation),
}

#[derive(Serialize, Deserialize)]
#[hdk_link_types]
pub enum LinkTypes {
  /// Listing Create -> Interest.
  ListingInterests,
  /// User Create -> Interest, for the member's own dashboard.
  UserInterests,
  /// Listing Create -> Agreement.
  ListingAgreements,
  /// User Create -> Agreement, written for both parties.
  UserAgreements,
  /// Agreement Create -> Response.
  AgreementResponses,
  /// Agreement Create -> Completion.
  AgreementCompletions,
  /// Agreement Create -> Review.
  AgreementReviews,
  /// Agreement Create -> Cancellation.
  AgreementCancellations,
  /// Agreement Create -> the counter-proposal that answers it, so a chain of
  /// rounds can be read forwards as well as back.
  AgreementCounters,
}
