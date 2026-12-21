import UniversalLoadingState from "../../../../components/universal-loading-state";

export default function AddTenantLoading(): React.ReactElement {
  return (
    <div className="p-8">
      <UniversalLoadingState size="compact" />
    </div>
  );
}
