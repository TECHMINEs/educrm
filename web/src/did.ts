/** The training office ticks off what somebody has really done. In a real office nobody listens. */
export const did = (what: string) => dispatchEvent(new CustomEvent('educrm-did', { detail: what }))
