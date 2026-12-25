import ipaddress
from collections.abc import Iterable
from ipaddress import IPv4Address, IPv6Address, IPv4Network, IPv6Network

from app.core.config import Settings, settings


def _networks(value: str) -> list[IPv4Network | IPv6Network]:
    networks: list[IPv4Network | IPv6Network] = []
    for item in value.split(","):
        candidate = item.strip()
        if candidate:
            networks.append(ipaddress.ip_network(candidate, strict=False))
    return networks


def _is_in_networks(address: IPv4Address | IPv6Address, networks: Iterable[IPv4Network | IPv6Network]) -> bool:
    return any(address.version == network.version and address in network for network in networks)


def is_tailscale_client(
    peer_address: str | None,
    headers: dict[str, str],
    config: Settings = settings,
) -> bool:
    if not peer_address:
        return False
    try:
        peer = ipaddress.ip_address(peer_address)
    except ValueError:
        return False

    client = peer
    trusted_proxies = _networks(config.tailscale_trusted_proxy_cidrs)
    if _is_in_networks(peer, trusted_proxies):
        forwarded = headers.get(config.tailscale_client_ip_header.lower(), "")
        first_hop = forwarded.split(",", maxsplit=1)[0].strip()
        try:
            client = ipaddress.ip_address(first_hop)
        except ValueError:
            return False

    return _is_in_networks(client, _networks(config.tailscale_cidrs))
