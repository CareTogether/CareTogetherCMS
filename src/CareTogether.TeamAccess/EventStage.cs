using System.Collections.Immutable;
using CareTogether.Utilities.EventLog;
using Newtonsoft.Json;

namespace CareTogether.TeamAccess;

/// <summary>
/// One event a change would append: the blob it goes to, the exact line written there, and how
/// to write it.
/// </summary>
public sealed record StagedEvent(
    Guid OrganizationId,
    Guid LocationId,
    string BlobName,
    string Line,
    Func<Task> WriteAsync
);

/// <summary>
/// Holds the events the Core resources append, so they can be shown before anything is written
/// and then written exactly as shown.
/// </summary>
public sealed class EventStage
{
    private readonly List<StagedEvent> events = [];

    public ImmutableList<StagedEvent> Events => events.ToImmutableList();

    public int Count => events.Count;

    public void Add(StagedEvent stagedEvent) => events.Add(stagedEvent);

    public void Clear() => events.Clear();
}

/// <summary>
/// An event log that reads from storage but stages appends instead of writing them. The resource
/// still treats the append as done and updates its in-memory model, so a later command (a family
/// for the person just created) sees the earlier one.
/// </summary>
public sealed class StagedEventLog<T> : IEventLog<T>
{
    private readonly AppendBlobEventLog<T> storage;
    private readonly string logType;
    private readonly EventStage stage;

    public StagedEventLog(AppendBlobEventLog<T> storage, string logType, EventStage stage)
    {
        this.storage = storage;
        this.logType = logType;
        this.stage = stage;
    }

    public IAsyncEnumerable<(T DomainEvent, long SequenceNumber)> GetAllEventsAsync(
        Guid organizationId,
        Guid locationId
    ) => storage.GetAllEventsAsync(organizationId, locationId);

    public Task AppendEventAsync(
        Guid organizationId,
        Guid locationId,
        T domainEvent,
        long expectedSequenceNumber
    )
    {
        stage.Add(
            new StagedEvent(
                organizationId,
                locationId,
                $"{organizationId}/{locationId}/{logType}/{storage.getBlobNumber(expectedSequenceNumber):D5}.ndjson",
                SerializeLikeAppendBlobEventLog(domainEvent),
                () =>
                    storage.AppendEventAsync(
                        organizationId,
                        locationId,
                        domainEvent,
                        expectedSequenceNumber
                    )
            )
        );
        return Task.CompletedTask;
    }

    // Must match the serialization in AppendBlobEventLog.AppendEventAsync, so the preview is the
    // line that lands in the blob.
    private static string SerializeLikeAppendBlobEventLog(T domainEvent) =>
        JsonConvert.SerializeObject(
            domainEvent,
            Formatting.None,
            new JsonSerializerSettings() { StringEscapeHandling = StringEscapeHandling.Default }
        );
}
