/**
 * hREA's entry and link type names, as a ready adapter fragment: several hApps
 * (any that embeds hREA) show the same `hrea_integrity` zome, so the tables
 * live here once. This is the only file of the package that names hREA.
 *
 *   zomeNames: composeZomeNames(hreaZomeNames, zomeNamesFromSource(dir))
 */
import type { ZomeNames } from '../types.mts';

/** The integrity zome name hREA's DNA gives. */
export const HREA_ZOME = 'hrea_integrity';

/** hREA happ-0.5.0-beta.1, dnas/hrea/zomes/integrity/hrea/src/lib.rs. */
export const HREA_ENTRY_TYPES = [
  'Agent', 'Agreement', 'ProcessSpecification', 'Plan', 'Process', 'Unit', 'ResourceSpecification',
  'RecipeProcess', 'RecipeExchange', 'Proposal', 'RecipeFlow', 'Commitment', 'Intent',
  'EconomicResource', 'EconomicEvent', 'Claim', 'SpatialThing', 'AgreementBundle'
];

export const HREA_LINK_TYPES = [
  'ReaAgentUpdates', 'AllAgents', 'ReaAgreementUpdates', 'AllAgreements', 'ReaProcessSpecificationUpdates',
  'AllProcessSpecifications', 'ReaPlanUpdates', 'AllPlans', 'ReaProcessSpecificationToReaProcesses',
  'ReaPlanToReaProcesses', 'ReaProcessUpdates', 'AllProcesses', 'ReaUnitUpdates', 'AllUnits',
  'ReaResourceSpecificationUpdates', 'AllResourceSpecifications', 'ReaRecipeProcessUpdates', 'AllRecipeProcesses',
  'ReaRecipeExchangeUpdates', 'AllRecipeExchanges', 'ReaProposalUpdates', 'AllProposals',
  'ReaRecipeExchangeToReaRecipeFlows', 'ReaRecipeExchangeToReaRecipeFlowsReciprocal',
  'ReaRecipeProcessToReaRecipeFlowInputs', 'ReaRecipeProcessToReaRecipeFlowOutputs', 'ReaRecipeFlowUpdates',
  'ReaProcessToInputs', 'ReaProcessToOutputs', 'ProviderToReaCommitments', 'ReceiverToReaCommitments',
  'ReaAgreementToReaCommitments', 'ReaPlanToReaCommitments', 'ReaPlanToIndependentDemands', 'ReaCommitmentUpdates',
  'ReaProcessToReaIntentInputs', 'ReaProcessToReaIntentOutputs', 'ProviderToReaIntents', 'ReceiverToReaIntents',
  'ReaIntentUpdates', 'ReaEconomicResourceToReaEconomicResources', 'ReaEconomicResourceUpdates',
  'AllEconomicResources', 'ReaProcessToReaEconomicEventInputs', 'ReaProcessToReaEconomicEventOutputs',
  'ProviderToReaEconomicEvents', 'ReceiverToReaEconomicEvents', 'ReaAgreementToReaEconomicEvents',
  'ReaEconomicEventToReaEconomicEvents', 'ReaEconomicEventUpdates', 'AllEconomicEvents',
  'ReaEconomicResourceToReaEconomicEvents', 'CommitmentToFulfillingEconomicEvents', 'IntentToSatisfyingCommitments',
  'IntentToSatisfyingEconomicEvents', 'ReaClaimUpdates', 'AllClaims', 'ReaSpatialThingUpdates', 'AllSpatialThings',
  'ReaAgreementBundleUpdates', 'AllAgreementBundles', 'AllCommitments', 'AllIntents', 'AllRecipeFlows',
  'ClaimToSettlingEvents'
];

export const hreaFragment = { zome: HREA_ZOME, entries: HREA_ENTRY_TYPES, links: HREA_LINK_TYPES } as const;

/** Names for the hREA zome, null for any other. */
export const hreaZomeNames: ZomeNames = (zome) => (zome === HREA_ZOME ? { entries: HREA_ENTRY_TYPES, links: HREA_LINK_TYPES } : null);
