import PropTypes from 'prop-types';

// Renders the hierarchical |__> branch connector and arrowhead around a session item row.
export default function SessionTreeBranch({ hasNext = false, centered = false, children }) {
  return (
    <div className="relative pl-8 sm:pl-10">
      {hasNext && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-3 left-3 top-0 w-0 border-l-2 border-outline/80 sm:left-4 dark:border-[#404040]"
        />
      )}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-3 top-0 w-4 rounded-bl-lg border-b-2 border-l-2 border-outline/80 sm:left-4 sm:w-5 dark:border-[#404040] ${
          centered ? 'h-1/2' : 'h-8'
        }`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-[1.6rem] -translate-y-1/2 border-y-[4px] border-l-[6px] border-y-transparent border-l-outline/90 sm:left-[2.1rem] dark:border-l-[#525252] ${
          centered ? 'top-1/2' : 'top-8'
        }`}
      />
      {children}
    </div>
  );
}

SessionTreeBranch.propTypes = {
  hasNext: PropTypes.bool,
  centered: PropTypes.bool,
  children: PropTypes.node,
};

