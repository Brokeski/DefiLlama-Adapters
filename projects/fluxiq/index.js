const REGISTRY = '0x1758888EC6BAd815e73aB08721114b01f4cAC4A4'
const getTotalAmounts = 'function getTotalAmounts() view returns (uint256 total0, uint256 total1)'

module.exports = {
  doublecounted: true,
  methodology: 'Counts token0 and token1 balances from getTotalAmounts() on each operating FluxIQ vault registered in the on-chain VaultRegistry.',
  ethereum: {
    tvl: async (api) => {
      const count = await api.call({ target: REGISTRY, abi: 'uint256:vaultsCount' })
      if (+count === 0) return

      const vaults = await api.call({
        target: REGISTRY,
        abi: 'function vaultsSlice(uint256 start, uint256 max) view returns (address[])',
        params: [0, count],
      })

      const [operating, supplies] = await Promise.all([
        api.multiCall({
          target: REGISTRY,
          abi: 'function isOperating(address vault) view returns (bool)',
          calls: vaults.map((vault) => ({ params: [vault] })),
        }),
        api.multiCall({ abi: 'erc20:totalSupply', calls: vaults, permitFailure: true }),
      ])

      const activeVaults = vaults.filter((_, i) => operating[i] && +supplies[i] > 0)
      if (!activeVaults.length) return

      const [token0s, token1s, bals] = await Promise.all([
        api.multiCall({ abi: 'address:token0', calls: activeVaults }),
        api.multiCall({ abi: 'address:token1', calls: activeVaults }),
        api.multiCall({ abi: getTotalAmounts, calls: activeVaults }),
      ])

      bals.forEach(({ total0, total1 }, i) => {
        api.add(token0s[i], total0)
        api.add(token1s[i], total1)
      })
    },
  },
}
